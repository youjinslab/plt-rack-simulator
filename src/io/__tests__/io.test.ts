import { describe, expect, it } from 'vitest'
import LZString from 'lz-string'
import { calculate } from '../../engine'
import { defaultScenario } from '../../engine/defaults'
import { reverseSearch } from '../../engine/reverse'
import { CALC_VERSION } from '../../engine/version'
import type { Scenario } from '../../engine/types'
import { decodeScenario, encodeScenario, readHash, applyDiff } from '../share'
import { buildCsv, csvCell } from '../csv'
import { deleteSaved, listSaved, loadSaved, saveScenario } from '../storage'

const total = (s: Scenario) => {
  const o = calculate(s)
  if (!o.ok) throw new Error('계산 실패')
  return o.result.total
}

const variants: [string, (s: Scenario) => void][] = [
  ['기본값', () => {}],
  ['기둥(맞춤)·끝 통로·교행', (s) => {
    s.columns.enabled = true
    s.columns.offsetXMm = 2000
    s.clearance.endAisleEnabled = true
    s.clearance.crossAisleEnabled = true
  }],
  ['유로·가로세로·방향', (s) => {
    Object.assign(s.pallet, { preset: 'EUR', widthMm: 800, depthMm: 1200, palletHeightMm: 144 })
    s.warehouse.sizeMode = 'dims'
    s.warehouse.widthM = 70
    s.warehouse.lengthM = 140
    s.goal.orientation = 'alongW'
    s.name = '테스트 "따옴표" 설정'
  }],
]

describe('공유 링크', () => {
  for (const [label, f] of variants) {
    it(`왕복: ${label}`, () => {
      const s = defaultScenario()
      f(s)
      const d = decodeScenario(encodeScenario(s))
      expect(d.calcChanged).toBe(false)
      expect(d.scenario).toEqual(s)
      expect(total(d.scenario)).toBe(total(s))
    })
  }
  it('역산 설정도 왕복', () => {
    const s = defaultScenario()
    s.goal.mode = 'qtyToArea'
    s.goal.targetPallets = 6000
    const d = decodeScenario(encodeScenario(s))
    expect(reverseSearch(d.scenario).areaPyeong).toBe(reverseSearch(s).areaPyeong)
  })
  it('기본값만이면 링크가 짧다', () => {
    expect(encodeScenario(defaultScenario()).length).toBeLessThan(80)
  })
  it('#s= 읽기', () => {
    expect(readHash('#s=abc')).toBe('abc')
    expect(readHash('#x=1&s=abc')).toBe('abc')
    expect(readHash('')).toBeNull()
  })
  it('깨진 링크 → 오류', () => {
    expect(() => decodeScenario('!!!깨진값')).toThrow()
    expect(() => decodeScenario(LZString.compressToEncodedURIComponent('{"v":1}'))).toThrow()
  })
  it('지원하지 않는 형식 버전 → 오류', () => {
    expect(() => decodeScenario(LZString.compressToEncodedURIComponent(JSON.stringify({ v: 99, c: 'x', d: {} })))).toThrow(/지원하지 않는/)
  })
  it('모르는 항목은 무시, 잘못된 종류·허용 밖 값은 오류', () => {
    const r = applyDiff({ foo: 1, warehouse: { heightMm: 8000, bogus: 2 } })
    expect(r.scenario.warehouse.heightMm).toBe(8000)
    expect(r.ignored).toEqual(['foo', 'warehouse.bogus'])
    expect(() => applyDiff({ goal: { orientation: 'xyz' } })).toThrow(/허용/)
    expect(() => applyDiff({ warehouse: { heightMm: '9000' } })).toThrow(/종류/)
    expect(() => applyDiff({ columns: { enabled: 1 } })).toThrow(/종류/)
  })
  it('계산 엔진 버전이 다르면 알림 표시용 플래그', () => {
    const code = LZString.compressToEncodedURIComponent(JSON.stringify({ v: 1, c: '0.0.1', d: {} }))
    const d = decodeScenario(code)
    expect(d.calcChanged).toBe(true)
    expect(d.calcVersion).toBe('0.0.1')
  })
  it('범위 밖 숫자는 링크에서 들어와도 validate 가 막는다', () => {
    const d = decodeScenario(LZString.compressToEncodedURIComponent(JSON.stringify({ v: 1, c: CALC_VERSION, d: { clearance: { aisleMm: -5 } } })))
    expect(calculate(d.scenario).ok).toBe(false)
  })
})

describe('CSV', () => {
  it('수식 주입 방지 · 따옴표', () => {
    expect(csvCell('=SUM(1)')).toBe(`"'=SUM(1)"`)
    expect(csvCell('+1')).toBe(`"'+1"`)
    expect(csvCell('@a')).toBe(`"'@a"`)
    expect(csvCell('a"b')).toBe('"a""b"')
    expect(csvCell(-3)).toBe('"-3"')
  })
  it('BOM · 결과 · 면책 · 계산 버전', () => {
    const s = defaultScenario()
    s.name = '=HYPERLINK("x")'
    const o = calculate(s)
    if (!o.ok) throw new Error()
    const csv = buildCsv(s, o.result, o.issues, CALC_VERSION)
    expect(csv.startsWith('﻿')).toBe(true)
    expect(csv).toContain('"총 보관 PLT","4736"')
    expect(csv).toContain(`"'=HYPERLINK(""x"")"`)
    expect(csv).toContain('면책')
    expect(csv).toContain(CALC_VERSION)
  })
})

describe('브라우저 저장', () => {
  const fake = () => {
    const m = new Map<string, string>()
    return { getItem: (k: string) => m.get(k) ?? null, setItem: (k: string, v: string) => void m.set(k, v) }
  }
  it('저장 → 목록 → 불러오기 → 같은 이름 덮어쓰기 → 삭제', () => {
    const st = fake()
    const a = defaultScenario()
    a.name = 'A안'
    a.clearance.aisleMm = 2800
    saveScenario(st, a)
    const b = defaultScenario()
    b.name = 'B안'
    saveScenario(st, b)
    expect(listSaved(st).map((x) => x.name)).toEqual(['B안', 'A안'])
    expect(loadSaved(st, 'A안').scenario.clearance.aisleMm).toBe(2800)
    a.clearance.aisleMm = 3000
    saveScenario(st, a)
    expect(listSaved(st).length).toBe(2)
    expect(loadSaved(st, 'A안').scenario.clearance.aisleMm).toBe(3000)
    deleteSaved(st, 'A안')
    expect(listSaved(st).map((x) => x.name)).toEqual(['B안'])
  })
  it('망가진 저장 내용은 빈 목록', () => {
    const st = fake()
    st.setItem('pltrack.scenarios', '{broken')
    expect(listSaved(st)).toEqual([])
  })
})
