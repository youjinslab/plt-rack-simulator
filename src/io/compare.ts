import { calculate } from '../engine'
import { reverseSearch, scenarioAtArea, type ReverseResult } from '../engine/reverse'
import { loadHeightOf, type Issue, type Result, type Scenario } from '../engine/types'

/** 비교할 한 쪽 안: 설정 → (역산 모드면 필요 면적) → 그 면적에서의 결과 */
export interface Side {
  label: string
  s: Scenario
  r: Result | null
  issues: Issue[]
  reverse?: ReverseResult
  error?: string
}

export function evaluateSide(label: string, s: Scenario): Side {
  let fwd = s
  let reverse: ReverseResult | undefined
  if (s.goal.mode === 'qtyToArea') {
    reverse = reverseSearch(s)
    if (reverse.status !== 'ok') {
      const why =
        reverse.status === 'noLevels' ? '높이 조건상 적재 불가' : reverse.status === 'unreachable' ? '10만 평 안에서 목표 수량 불가' : '입력값 오류'
      return { label, s, r: null, issues: [], reverse, error: why }
    }
    fwd = scenarioAtArea(s, reverse.areaPyeong)
  }
  const out = calculate(fwd)
  if (!out.ok) return { label, s, r: null, issues: out.issues, reverse, error: out.issues.map((i) => i.message).join(' / ') }
  return { label, s: fwd, r: out.result, issues: out.issues, reverse }
}

export interface CmpRow {
  group: '결과' | '조건'
  label: string
  a: string
  b: string
  /** B − A (숫자 항목만) */
  diff?: string
  /** B 가 A 보다 좋은지 (숫자 항목만): 'better' | 'worse' | 'same' */
  trend?: 'better' | 'worse' | 'same'
  /** 조건 항목: A·B 가 다른지 */
  changed: boolean
}

const n0 = (v: number) => Math.round(v).toLocaleString('ko-KR')
const n1 = (v: number) => v.toLocaleString('ko-KR', { minimumFractionDigits: 1, maximumFractionDigits: 1 })
const signed = (v: number, f: (x: number) => string) => (v > 0 ? '+' : v < 0 ? '−' : '±') + f(Math.abs(v))

/** 숫자 결과 한 줄. higher = 클수록 좋은 항목 */
function numRow(label: string, a: number | null, b: number | null, fmt: (x: number) => string, higher: boolean, pct = false): CmpRow {
  if (a === null || b === null || !Number.isFinite(a) || !Number.isFinite(b))
    return { group: '결과', label, a: a === null ? '—' : fmt(a), b: b === null ? '—' : fmt(b), changed: false }
  const d = b - a
  // 표시 단위에서 같으면 같다고 본다
  const same = fmt(a) === fmt(b)
  const p = pct && a !== 0 ? ` (${signed((d / a) * 100, n1)}%)` : ''
  return {
    group: '결과',
    label,
    a: fmt(a),
    b: fmt(b),
    diff: same ? '0' : signed(d, fmt) + p,
    trend: same ? 'same' : d > 0 === higher ? 'better' : 'worse',
    changed: !same,
  }
}

function textRow(label: string, a: string, b: string): CmpRow {
  return { group: '조건', label, a, b, changed: a !== b }
}

const aisleLabel = (s: Scenario) =>
  ({ counterbalance: '카운터밸런스', reach: '리치트럭', vna: 'VNA', custom: '직접' })[s.clearance.aislePreset] + ` ${n0(s.clearance.aisleMm)}`

function conditions(s: Scenario, r: Result | null): string[] {
  const wh = s.warehouse
  const p = s.pallet
  const k = s.columns
  const c = s.clearance
  return [
    s.goal.mode === 'qtyToArea' ? `수량→면적 (목표 ${n0(s.goal.targetPallets)} PLT)` : '면적→수량',
    wh.sizeMode === 'area' ? `${n0(wh.areaValue)}${wh.areaUnit === 'pyeong' ? '평' : '㎡'} · ${wh.ratioW}:${wh.ratioL}` : `${wh.widthM} × ${wh.lengthM} m`,
    `${n0(wh.heightMm)} / 여유 ${n0(wh.ceilingClearMm)}`,
    `${wh.storageShare} : ${wh.floorShare}`,
    `${p.preset === 'custom' ? '직접' : p.preset} ${p.widthMm}×${p.depthMm} · 전체 ${n0(loadHeightOf(p))}`,
    r ? `칸 ${n0(r.rackSpec.indBayMm)}/${n0(r.rackSpec.conBayMm)} · 깊이 ${n0(r.rackSpec.depthMm)} · 높이 ${n0(s.rack.heightMm)}` : '—',
    aisleLabel(s),
    `${c.endAisleEnabled ? `끝 ${n0(c.endAisleMm)}` : '끝 없음'} · ${c.crossAisleEnabled ? `교행 ${n0(c.crossAisleMm)}/${n0(c.maxRunMm)}` : '교행 없음'}`,
    k.enabled ? `${n0(k.spanXMm)}×${n0(k.spanZMm)} · ${n0(k.sizeXMm)}×${n0(k.sizeZMm)} · 첫 ${n0(k.offsetXMm)}/${n0(k.offsetZMm)} · ${k.alignToColumns ? '맞춤' : '일반'}` : '없음',
    s.goal.orientation === 'alongL' ? '세로와 나란히' : '가로와 나란히',
  ]
}

const COND_LABELS = ['계산 방향', '창고 크기', '창고 높이 / 천장 여유', '보관 : 평치', '파렛트', '랙 규격', '지게차 · 통로 폭', '끝 · 교행 통로', '기둥', '랙 방향']

export function compareRows(A: Side, B: Side): CmpRow[] {
  const ra = A.r
  const rb = B.r
  const v = (r: Result | null, f: (r: Result) => number) => (r ? f(r) : null)
  const rows: CmpRow[] = [
    numRow('총 보관 PLT', v(ra, (r) => r.total), v(rb, (r) => r.total), n0, true, true),
    numRow('평당 PLT', v(ra, (r) => r.perPyeong), v(rb, (r) => r.perPyeong), n1, true),
    numRow('면적 (평)', v(ra, (r) => r.areaPyeong), v(rb, (r) => r.areaPyeong), n0, false, true),
    numRow('1단 PLT (차감 후)', v(ra, (r) => r.netPerLevel), v(rb, (r) => r.netPerLevel), n0, true),
    numRow('기둥으로 뺀 자리/단', v(ra, (r) => r.removedByColumnsPerLevel), v(rb, (r) => r.removedByColumnsPerLevel), n0, false),
    numRow('통로 기둥 영향/단', v(ra, (r) => r.blockedByAislePerLevel), v(rb, (r) => r.blockedByAislePerLevel), n0, false),
    numRow('단수', v(ra, (r) => r.levels), v(rb, (r) => r.levels), n0, true),
    numRow('적용 통로 폭 (mm)', v(ra, (r) => r.aisleUsedMm), v(rb, (r) => r.aisleUsedMm), n0, false),
  ]
  const shape = (r: Result | null) => (r ? `${r.rows} × ${r.slots} × ${r.levels}` : '—')
  const size = (r: Result | null) => (r ? `${n1(r.buildingWm)} × ${n1(r.buildingLm)} m` : '—')
  rows.push({ group: '결과', label: '줄 × 자리 × 단', a: shape(ra), b: shape(rb), changed: shape(ra) !== shape(rb) })
  rows.push({ group: '결과', label: '창고 가로 × 세로', a: size(ra), b: size(rb), changed: size(ra) !== size(rb) })
  const ca = conditions(A.s, ra)
  const cb = conditions(B.s, rb)
  COND_LABELS.forEach((l, i) => rows.push(textRow(l, ca[i], cb[i])))
  return rows
}
