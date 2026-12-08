import LZString from 'lz-string'
import { defaultScenario } from '../engine/defaults'
import { CALC_VERSION } from '../engine/version'
import type { Scenario } from '../engine/types'

export const SCHEMA_VERSION = 1
/** 이보다 긴 링크는 메신저에서 잘릴 수 있어 안내한다 */
export const MAX_LINK_LENGTH = 2000

/** 글자 값이 들어갈 수 있는 항목과 허용 값. 여기 없는 글자 항목은 이름(name)뿐이다. */
const ENUMS: Record<string, readonly string[]> = {
  'warehouse.sizeMode': ['area', 'dims'],
  'warehouse.areaUnit': ['pyeong', 'm2'],
  'columns.aisleBlockMode': ['deduct', 'warn'],
  'pallet.preset': ['T11', 'T12', 'EUR', 'custom'],
  'rack.planMode': ['auto', 'manual'],
  'clearance.aislePreset': ['counterbalance', 'reach', 'vna', 'custom'],
  'goal.mode': ['areaToQty', 'qtyToArea'],
  'goal.levelsMode': ['auto', 'manual'],
  'goal.orientation': ['alongL', 'alongW'],
}

type Plain = Record<string, unknown>
const isObj = (v: unknown): v is Plain => typeof v === 'object' && v !== null && !Array.isArray(v)

/** 기본값과 다른 항목만 남긴다 (링크를 짧게) */
export function diffFromDefaults(s: Scenario): Plain {
  const base = defaultScenario() as unknown as Plain
  const cur = s as unknown as Plain
  const out: Plain = {}
  for (const [sec, v] of Object.entries(cur)) {
    if (sec === 'schemaVersion' || sec === 'calcProfile') continue
    if (isObj(v) && isObj(base[sec])) {
      const d: Plain = {}
      for (const [k, x] of Object.entries(v)) if (!Object.is(x, (base[sec] as Plain)[k])) d[k] = x
      if (Object.keys(d).length) out[sec] = d
    } else if (!Object.is(v, base[sec])) out[sec] = v
  }
  return out
}

/**
 * 받은 값을 기본값 위에 덮어쓴다. 모르는 항목은 무시하고, 종류가 다른 값·허용되지 않은 글자 값은 오류.
 * 숫자 범위 같은 검사는 그다음 validate() 가 한다.
 */
export function applyDiff(diff: unknown): { scenario: Scenario; ignored: string[] } {
  if (!isObj(diff)) throw new Error('설정 형식이 아닙니다')
  const s = defaultScenario() as unknown as Plain
  const ignored: string[] = []
  for (const [sec, v] of Object.entries(diff)) {
    if (!(sec in s) || sec === 'schemaVersion' || sec === 'calcProfile') {
      ignored.push(sec)
      continue
    }
    const target = s[sec]
    if (!isObj(target)) {
      if (typeof v !== typeof target) throw new Error(`'${sec}' 값의 종류가 맞지 않습니다`)
      s[sec] = v
      continue
    }
    if (!isObj(v)) throw new Error(`'${sec}' 값의 종류가 맞지 않습니다`)
    for (const [k, x] of Object.entries(v)) {
      const path = `${sec}.${k}`
      if (!(k in target)) {
        ignored.push(path)
        continue
      }
      const want = typeof target[k]
      if (typeof x !== want) throw new Error(`'${path}' 값의 종류가 맞지 않습니다`)
      if (want === 'string' && ENUMS[path] && !ENUMS[path].includes(x as string)) throw new Error(`'${path}' 값이 허용 범위가 아닙니다`)
      if (want === 'number' && !Number.isFinite(x)) throw new Error(`'${path}' 숫자가 아닙니다`)
      target[k] = x
    }
  }
  return { scenario: s as unknown as Scenario, ignored }
}

export interface Envelope {
  v: number
  c: string
  d: Plain
}

export function encodeScenario(s: Scenario): string {
  const env: Envelope = { v: SCHEMA_VERSION, c: CALC_VERSION, d: diffFromDefaults(s) }
  return LZString.compressToEncodedURIComponent(JSON.stringify(env))
}

export interface DecodeResult {
  scenario: Scenario
  calcVersion: string
  calcChanged: boolean
  ignored: string[]
}

/** 저장 형식 버전이 다르면 여기서 변환한다. 지금은 1 하나뿐. */
function migrate(env: Envelope): Envelope {
  if (env.v === SCHEMA_VERSION) return env
  throw new Error(`지원하지 않는 저장 형식(v${env.v})입니다`)
}

export function decodeEnvelope(raw: unknown): DecodeResult {
  if (!isObj(raw) || typeof raw.v !== 'number' || !isObj(raw.d)) throw new Error('설정 형식이 아닙니다')
  const env = migrate({ v: raw.v, c: typeof raw.c === 'string' ? raw.c : '', d: raw.d })
  const { scenario, ignored } = applyDiff(env.d)
  return { scenario, calcVersion: env.c, calcChanged: env.c !== CALC_VERSION, ignored }
}

export function decodeScenario(code: string): DecodeResult {
  const json = LZString.decompressFromEncodedURIComponent(code)
  if (!json) throw new Error('링크를 읽지 못했습니다')
  let raw: unknown
  try {
    raw = JSON.parse(json)
  } catch {
    throw new Error('링크를 읽지 못했습니다')
  }
  return decodeEnvelope(raw)
}

/** 현재 주소 기준 공유 링크 */
export function shareUrl(s: Scenario, base = `${location.origin}${location.pathname}`): string {
  return `${base}#s=${encodeScenario(s)}`
}

/** 주소의 #s= 부분 */
export function readHash(hash: string): string | null {
  const m = /[#&]s=([^&]+)/.exec(hash)
  return m ? m[1] : null
}
