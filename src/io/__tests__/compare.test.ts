import { describe, expect, it } from 'vitest'
import { defaultScenario } from '../../engine/defaults'
import { compareRows, evaluateSide } from '../compare'

const row = (rows: ReturnType<typeof compareRows>, label: string) => rows.find((r) => r.label === label)!

describe('A안 vs B안 비교', () => {
  it('같은 설정이면 차이 0, 바뀐 조건 없음', () => {
    const a = evaluateSide('A', defaultScenario())
    const b = evaluateSide('B', defaultScenario())
    const rows = compareRows(a, b)
    expect(row(rows, '총 보관 PLT')).toMatchObject({ a: '4,736', b: '4,736', diff: '0', trend: 'same' })
    expect(rows.filter((r) => r.group === '조건' && r.changed)).toEqual([])
  })
  it('B 리치트럭 2,800: +592 (+12.5%), 통로 조건만 바뀜', () => {
    const sb = defaultScenario()
    sb.clearance.aislePreset = 'reach'
    sb.clearance.aisleMm = 2800
    const rows = compareRows(evaluateSide('A', defaultScenario()), evaluateSide('B', sb))
    expect(row(rows, '총 보관 PLT')).toMatchObject({ a: '4,736', b: '5,328', diff: '+592 (+12.5%)', trend: 'better' })
    expect(row(rows, '적용 통로 폭 (mm)')).toMatchObject({ diff: '−500', trend: 'better' })
    expect(rows.filter((r) => r.group === '조건' && r.changed).map((r) => r.label)).toEqual(['지게차 · 통로 폭'])
  })
  it('B 기둥 켬: 총 PLT 감소는 worse, 기둥 조건 표시', () => {
    const sb = defaultScenario()
    sb.columns.enabled = true
    const rows = compareRows(evaluateSide('A', defaultScenario()), evaluateSide('B', sb))
    expect(row(rows, '총 보관 PLT').trend).toBe('worse')
    expect(row(rows, '기둥으로 뺀 자리/단').trend).toBe('worse')
    expect(row(rows, '기둥').changed).toBe(true)
  })
  it('수량→면적 안은 필요 면적으로 비교 (면적이 작을수록 better)', () => {
    const sa = defaultScenario()
    sa.goal.mode = 'qtyToArea'
    sa.goal.targetPallets = 4736
    const sb = structuredClone(sa)
    sb.clearance.aislePreset = 'reach'
    sb.clearance.aisleMm = 2800
    const A = evaluateSide('A', sa)
    const B = evaluateSide('B', sb)
    expect(A.reverse?.status).toBe('ok')
    expect(A.r!.total).toBeGreaterThanOrEqual(4736)
    const rows = compareRows(A, B)
    expect(row(rows, '면적 (평)').trend).toBe('better')
    expect(Number(row(rows, '면적 (평)').b.replace(/,/g, ''))).toBeLessThan(Number(row(rows, '면적 (평)').a.replace(/,/g, '')))
  })
  it('오류 안은 결과 칸이 — 이고 오류 문구를 돌려준다', () => {
    const sb = defaultScenario()
    sb.clearance.aisleMm = -1
    const B = evaluateSide('B', sb)
    expect(B.r).toBeNull()
    expect(B.error).toBeTruthy()
    const rows = compareRows(evaluateSide('A', defaultScenario()), B)
    expect(row(rows, '총 보관 PLT').b).toBe('—')
  })
})
