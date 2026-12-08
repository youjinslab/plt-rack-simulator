import { describe, expect, it } from 'vitest'
import { calculate } from '../index'
import { defaultScenario, PALLET_PRESETS } from '../defaults'
import { rowCases, slotCases, rowSequence, slotSequence } from '../cases'
import { deriveRackSpec } from '../rackSpec'
import { computeLevels } from '../levels'
import { reverseSearch, scenarioAtArea, totalAt } from '../reverse'
import { alignedRows, makeFrame } from '../layout'
import type { Result, RowCaseId, Scenario } from '../types'

function ok(s: Scenario): Result {
  const out = calculate(s)
  if (!out.ok) throw new Error('계산 실패: ' + out.issues.map((i) => i.code).join(','))
  return out.result
}
function codes(s: Scenario): string[] {
  return calculate(s).issues.map((i) => i.code)
}
const sum = (xs: { lengthMm: number }[]) => xs.reduce((a, b) => a + b.lengthMm, 0)

// 참고 계산표 기본 조건의 치수
const S = 1000, B = 2200, A = 3300, w = 150, I = 1385, C = 2585

describe('기본값 — 참고 계산표와 일치', () => {
  const r = ok(defaultScenario())
  it('줄 16 · 자리 74 · 1단 1,184 · 4단 4,736', () => {
    expect(r.rows).toBe(16)
    expect(r.slots).toBe(74)
    expect(r.grossPerLevel).toBe(1184)
    expect(r.levels).toBe(4)
    expect(r.total).toBe(4736)
  })
  it('평당 원시값 2.368', () => {
    expect(r.perPyeong).toBeCloseTo(2.368, 3)
  })
  it('면적 환산', () => {
    expect(r.areaM2).toBeCloseTo(6611.58, 2)
    expect(r.buildingWm).toBeCloseTo(57.495, 2)
    expect(r.buildingLm).toBeCloseTo(114.99, 1)
    expect(r.floorAreaM2).toBeCloseTo(1983.47, 1)
    expect(r.rackAreaM2).toBeCloseTo(4628.11, 1)
    expect(r.levelPitchMm).toBe(2000)
    expect(r.rackZoneWmm).toBeCloseTo(48104.6, 0)
    expect(r.rackZoneLmm).toBeCloseTo(96209.2, 0)
  })
})

describe('가로 줄 경우 (4가지)', () => {
  const cases = rowCases(48104.6, S, B, A, w)
  it('고정 길이 D 와 줄 수', () => {
    expect(cases.map((c) => c.fixedLengthMm)).toEqual([5600, 4450, 4450, 3300])
    expect(cases.map((c) => c.total)).toEqual([16, 15, 15, 16])
    expect(cases.every((c) => c.pitchMm === 5500)).toBe(true)
  })
  it('동점이면 표 순서(II) 채택', () => {
    expect(cases.find((c) => c.selected)?.caseId).toBe('II')
  })
  it('배열 순서 길이 합 = D + n × 피치', () => {
    for (const c of cases) {
      const seq = rowSequence(c.caseId as Exclude<RowCaseId, 'AL'>, c.repeatCount, S, B, A, w)
      expect(sum(seq)).toBeCloseTo(c.fixedLengthMm + c.repeatCount * c.pitchMm, 6)
    }
  })
})

describe('세로 자리 경우 (2가지)', () => {
  const cases = slotCases(96209.2, I, C, w)
  it('고정 길이 D 와 자리 수', () => {
    expect(cases.map((c) => c.fixedLengthMm)).toEqual([1685, 300])
    expect(cases.map((c) => c.total)).toEqual([73, 74])
    expect(cases.find((c) => c.selected)?.caseId).toBe('CC')
  })
  it('배열 순서 길이 합 = D + n × 피치', () => {
    for (const c of cases) {
      const seq = slotSequence(c.caseId, c.repeatCount, I, C, w)
      expect(sum(seq)).toBeCloseTo(c.fixedLengthMm + c.repeatCount * c.pitchMm, 6)
    }
  })
})

describe('0 가드 경계 — 원본 IF 수식과 같은 값', () => {
  // 원본: IF(OR(D>L, pitch>L), 0, INT((L-D)/pitch)*2 + extra)
  const excel = (L: number, D: number, pitch: number, extra: number) =>
    D > L || pitch > L ? 0 : Math.floor((L - D) / pitch) * 2 + extra
  for (const L of [1684, 1685, 2584, 2585, 2586, 4270, 5170]) {
    it(`L = ${L}`, () => {
      const cs = slotCases(L, I, C, w)
      expect(cs[0].total).toBe(excel(L, 1685, C, 1))
      expect(cs[1].total).toBe(excel(L, 300, C, 0))
      expect(cs.every((c) => c.total >= 0)).toBe(true)
    })
  }
  for (const W of [3299, 3300, 5499, 5500, 5600, 11100]) {
    it(`W = ${W}`, () => {
      const cs = rowCases(W, S, B, A, w)
      expect(cs.map((c) => c.total)).toEqual([
        excel(W, 5600, 5500, 2),
        excel(W, 4450, 5500, 1),
        excel(W, 4450, 5500, 1),
        excel(W, 3300, 5500, 0),
      ])
    })
  }
})

describe('랙 규격 자동 유도', () => {
  it('파렛트 1,100 × 1,100 → 1,385 / 2,585 / 1,000 / 2,200', () => {
    const s = defaultScenario()
    const r = deriveRackSpec(s.pallet, s.rack, s.clearance)
    expect([r.indBayMm, r.conBayMm, r.depthMm, r.b2bDepthMm]).toEqual([1385, 2585, 1000, 2200])
  })
  it('파렛트 1,200 × 1,000 이면 규격과 수량이 바뀐다', () => {
    const s = defaultScenario()
    s.pallet.widthMm = 1200
    s.pallet.depthMm = 1000
    const r = deriveRackSpec(s.pallet, s.rack, s.clearance)
    expect([r.indBayMm, r.conBayMm, r.depthMm]).toEqual([1485, 2785, 900])
    expect(ok(s).total).not.toBe(4736)
  })
})

describe('파렛트 규격', () => {
  it('기본 T11 1,100×1,100×150 + 적재물 1,500 → 단 높이 2,000, 4단 4,736', () => {
    const s = defaultScenario()
    expect([s.pallet.preset, s.pallet.widthMm, s.pallet.depthMm, s.pallet.palletHeightMm, s.pallet.cargoHeightMm]).toEqual(['T11', 1100, 1100, 150, 1500])
    const r = ok(s)
    expect(r.levelPitchMm).toBe(2000)
    expect(r.total).toBe(4736)
  })
  it('유로 800×1200 → 칸 1,085 / 2,085… 랙 깊이 1,100', () => {
    const s = defaultScenario()
    Object.assign(s.pallet, { preset: 'EUR', ...PALLET_PRESETS.EUR })
    const r = deriveRackSpec(s.pallet, s.rack, s.clearance)
    expect([r.indBayMm, r.conBayMm, r.depthMm]).toEqual([1085, 1985, 1100])
  })
})

describe('단수', () => {
  const s = defaultScenario()
  const lv = (h: number, clear = 1000) =>
    computeLevels({ ...s.warehouse, heightMm: h, ceilingClearMm: clear }, s.pallet, s.rack, s.clearance).byHeight
  it('전체 높이 1,650 · 단 높이 2,000: H 9,000 → 4 · 8,650 → 4 · 8,649 → 3 · 7,000 → 3', () => {
    // 4단 최상단 적재물 윗면 = 3 × 2,000 + 1,650 = 7,650 ≤ H − 1,000
    expect(lv(9000)).toBe(4)
    expect(lv(8650)).toBe(4)
    expect(lv(8649)).toBe(3)
    expect(lv(7000)).toBe(3)
  })
  it('적재 높이 > 유효 높이 → 0', () => {
    expect(lv(2000, 1000)).toBe(0)
  })
  it('랙 높이 한계', () => {
    const r = computeLevels(s.warehouse, s.pallet, { ...s.rack, heightMm: 4000 }, s.clearance)
    expect(r.byRack).toBe(2) // 1 + ⌊(4,000 − 150) ÷ 2,000⌋
    expect(r.levels).toBe(2)
  })
})

describe('비율·방향·도형 일관성', () => {
  it('비율 1:2 와 2:4 결과 동일', () => {
    const a = defaultScenario()
    const b = defaultScenario()
    b.warehouse.ratioW = 2
    b.warehouse.ratioL = 4
    expect(ok(b).total).toBe(ok(a).total)
  })
  it('alongW 결과 = 가로·세로를 바꾼 alongL 결과', () => {
    const a = defaultScenario()
    a.warehouse.sizeMode = 'dims'
    a.warehouse.widthM = 60
    a.warehouse.lengthM = 110
    a.goal.orientation = 'alongW'
    const b = defaultScenario()
    b.warehouse.sizeMode = 'dims'
    b.warehouse.widthM = 110
    b.warehouse.lengthM = 60
    const ra = ok(a)
    const rb = ok(b)
    expect(ra.total).toBe(rb.total)
    expect(ra.rows).toBe(rb.rows)
    expect(ra.slots).toBe(rb.slots)
  })
  it('도형 자리 수 × 단 = 총 PLT (방향 두 가지)', () => {
    for (const o of ['alongL', 'alongW'] as const) {
      const s = defaultScenario()
      s.goal.orientation = o
      const r = ok(s)
      expect(r.geometry.slots.length * r.levels).toBe(r.total)
      expect(r.geometry.rows.length).toBe(r.rows * r.runs)
    }
  })
  it('㎡ 입력 = 같은 면적의 평 입력', () => {
    const s = defaultScenario()
    s.warehouse.areaUnit = 'm2'
    s.warehouse.areaValue = 2000 * 3.30579
    expect(ok(s).total).toBe(4736)
  })
  it('평치·데드 구역은 랙 방향과 무관', () => {
    const a = defaultScenario()
    const b = defaultScenario()
    b.goal.orientation = 'alongW'
    expect(ok(b).geometry.zones).toEqual(ok(a).geometry.zones)
    expect(ok(b).geometry.rackZone).toEqual(ok(a).geometry.rackZone)
  })
  it('평치 구역 면적 = 평치 비율 면적 (데드스페이스 없음)', () => {
    const r = ok(defaultScenario())
    const area = r.geometry.zones.reduce((a, z) => a + ((z.x1 - z.x0) * (z.z1 - z.z0)) / 1e6, 0)
    expect(area).toBeCloseTo(r.floorAreaM2, 3)
    expect(r.geometry.zones.every((z) => z.kind === 'floor')).toBe(true)
  })
  it('보관 : 평치 = 7 : 3 기본, 8 : 2 면 수량 증가', () => {
    const s = defaultScenario()
    expect([s.warehouse.storageShare, s.warehouse.floorShare]).toEqual([7, 3])
    s.warehouse.storageShare = 8
    s.warehouse.floorShare = 2
    expect(ok(s).total).toBeGreaterThan(4736)
  })
})

describe('입력 검증', () => {
  const mut = (f: (s: Scenario) => void) => {
    const s = defaultScenario()
    f(s)
    return s
  }
  it('RANGE — 음수·0·NaN·소수 단수', () => {
    expect(codes(mut((s) => (s.warehouse.areaValue = -1)))).toContain('RANGE')
    expect(codes(mut((s) => (s.clearance.aisleMm = 0)))).toContain('RANGE')
    expect(codes(mut((s) => (s.pallet.widthMm = Number.NaN)))).toContain('RANGE')
    expect(codes(mut((s) => (s.rack.maxLevels = 3.5)))).toContain('RANGE')
    expect(calculate(mut((s) => (s.warehouse.ratioW = 0)))).toMatchObject({ ok: false })
  })
  it('보관 비율 0 이면 RANGE', () => {
    expect(codes(mut((s) => (s.warehouse.storageShare = 0)))).toContain('RANGE')
  })
  it('CEILING — 천장 여유 ≥ 창고 높이', () => {
    expect(codes(mut((s) => (s.warehouse.ceilingClearMm = 9000)))).toContain('CEILING')
  })
  it('LIMIT — 면적 상한', () => {
    expect(codes(mut((s) => (s.warehouse.areaValue = 200000)))).toContain('LIMIT')
  })
  it('BAY_FIT — 수동 칸폭에 파렛트가 안 들어감', () => {
    expect(
      codes(
        mut((s) => {
          s.rack.planMode = 'manual'
          s.rack.manualConBayMm = 2000
        }),
      ),
    ).toContain('BAY_FIT')
  })
  it('LEVELS_EXCEED — 수동 단수가 높이 한계를 넘음', () => {
    expect(
      codes(
        mut((s) => {
          s.goal.levelsMode = 'manual'
          s.goal.levelsManual = 6
        }),
      ),
    ).toContain('LEVELS_EXCEED')
  })
  it('RACK_TOO_TALL 은 경고 — 계산은 됨', () => {
    const out = calculate(mut((s) => (s.warehouse.heightMm = 7500)))
    expect(out.ok).toBe(true)
    expect(out.issues.map((i) => i.code)).toContain('RACK_TOO_TALL')
  })
})

const withCols = (f: (s: Scenario) => void) => {
  const s = defaultScenario()
  s.columns.enabled = true
  s.columns.alignToColumns = false // 아래 기둥 테스트는 일반 배치 기준 (맞춤 배치는 따로)
  f(s)
  return s
}

describe('기둥 반영', () => {
  it('외벽선 기둥만 있으면 기둥 끔과 똑같다 (원본 선택 순서 유지)', () => {
    const r = ok(withCols((s) => Object.assign(s.columns, { offsetXMm: 0, offsetZMm: 0, spanXMm: 100000, spanZMm: 200000 })))
    expect(r.total).toBe(4736)
    expect(r.removedByColumnsPerLevel).toBe(0)
    expect(r.columnCount).toBe(0)
    expect(r.rowCases.find((c) => c.selected)?.caseId).toBe('II')
    expect(r.slotCases.find((c) => c.selected)?.caseId).toBe('CC')
  })
  it('기둥 1개가 랙 칸 위 → 그 칸 2자리 × 4단 제외 = 4,728', () => {
    // II 첫 등맞대기 줄 x [4450,5450], CC 첫 칸 z [150,2735]
    const r = ok(withCols((s) => Object.assign(s.columns, { offsetXMm: 5000, spanXMm: 100000, offsetZMm: 1000, spanZMm: 200000 })))
    expect(r.columnCount).toBe(1)
    expect(r.removedByColumnsPerLevel).toBe(2)
    expect(r.total).toBe(4728)
    expect(r.geometry.removedBays.length).toBe(1)
    expect(r.geometry.slots.length * r.levels).toBe(r.total)
  })
  it('한 칸에 기둥이 여러 개여도 칸은 한 번만 뺀다', () => {
    // z 간격 1,500 < 칸폭 2,585 → 그 줄의 모든 칸에 기둥, 칸 몇 개는 기둥 2개
    const r = ok(withCols((s) => Object.assign(s.columns, { offsetXMm: 5000, spanXMm: 100000, offsetZMm: 1000, spanZMm: 1500 })))
    expect(r.removedByColumnsPerLevel).toBe(74)
    expect(r.total).toBe((1184 - 74) * 4)
  })
  it('통로 안 기둥 — 차감: 양옆 줄 × 2칸 = 8자리/단 → 4,704', () => {
    // II 통로 x [28650,31950], 기둥 (30000, 60000) ± 1,500 → 칸 22·23
    const r = ok(withCols((s) => Object.assign(s.columns, { offsetXMm: 30000, spanXMm: 100000, offsetZMm: 60000, spanZMm: 100000 })))
    expect(r.aisleColumnHits).toBe(1)
    expect(r.blockedByAislePerLevel).toBe(8)
    expect(r.removedByColumnsPerLevel).toBe(0)
    expect(r.total).toBe(4704)
    expect(r.minAisleClearMm).toBeCloseTo(1650, 6)
    expect(r.geometry.slots.length * r.levels).toBe(r.total)
    expect(codes(withCols((s) => Object.assign(s.columns, { offsetXMm: 30000, spanXMm: 100000, offsetZMm: 60000, spanZMm: 100000 })))).toContain('AISLE_COLUMN')
  })
  it('통로 안 기둥 — 경고만: 수량 그대로 4,736', () => {
    const r = ok(
      withCols((s) => Object.assign(s.columns, { offsetXMm: 30000, spanXMm: 100000, offsetZMm: 60000, spanZMm: 100000, aisleBlockMode: 'warn' })),
    )
    expect(r.blockedByAislePerLevel).toBe(8)
    expect(r.total).toBe(4736)
    expect(r.geometry.blockedBays.length).toBe(4)
    expect(r.geometry.slots.length * r.levels).toBe(r.total)
  })
  it('기둥 위치는 랙 방향과 무관 · 방향 전환 = 가로세로·기둥값 교환', () => {
    const cols = { offsetXMm: 5000, spanXMm: 20000, offsetZMm: 3000, spanZMm: 15000 }
    const a = withCols((s) => {
      s.warehouse.sizeMode = 'dims'
      s.warehouse.widthM = 60
      s.warehouse.lengthM = 110
      Object.assign(s.columns, cols)
    })
    const a2 = structuredClone(a)
    a2.goal.orientation = 'alongW'
    expect(ok(a2).geometry.columns).toEqual(ok(a).geometry.columns)
    const b = withCols((s) => {
      s.warehouse.sizeMode = 'dims'
      s.warehouse.widthM = 110
      s.warehouse.lengthM = 60
      Object.assign(s.columns, { offsetXMm: 3000, spanXMm: 15000, offsetZMm: 5000, spanZMm: 20000 })
    })
    const ra = ok(a2)
    const rb = ok(b)
    expect(ra.total).toBe(rb.total)
    expect(ra.removedByColumnsPerLevel).toBe(rb.removedByColumnsPerLevel)
    expect(ra.blockedByAislePerLevel).toBe(rb.blockedByAislePerLevel)
  })
  it('기둥 기본값(11m 격자) — 도형과 수량 일치', () => {
    const r = ok(withCols(() => {}))
    expect(r.total).toBeLessThan(4736)
    expect(r.geometry.slots.length * r.levels).toBe(r.total)
    expect(r.selectionByColumns).toBe(true)
  })
  it('LIMIT — 기둥 개수 상한', () => {
    expect(codes(withCols((s) => Object.assign(s.columns, { spanXMm: 100, spanZMm: 100 })))).toContain('LIMIT')
  })
})

describe('기둥 맞춤 배치 (통로폭 자동)', () => {
  const aligned = (f: (s: Scenario) => void = () => {}) => {
    const s = defaultScenario()
    s.columns.enabled = true // 기본: 11m 격자, 맞춤 켬
    f(s)
    return s
  }
  const noColumnInAisle = (r: Result) => {
    for (const a of r.geometry.aisles)
      for (const c of r.geometry.columns) {
        const cx = (c.x0 + c.x1) / 2
        const cz = (c.z0 + c.z1) / 2
        expect(cx > a.x0 && cx < a.x1 && cz > a.z0 && cz < a.z1).toBe(false)
      }
  }
  it('기본 11m (첫 기둥 0): 일반 배치가 이미 통로 기둥 0 → 그대로 4,176 (통로 3,300)', () => {
    const r = ok(aligned())
    expect(r.alignMode).toBe('clear')
    expect(r.aisleColumnHits).toBe(0)
    expect(r.total).toBe(4176)
    expect(r.aisleUsedMm).toBe(3300)
    noColumnInAisle(r)
  })
  it('첫 기둥 위치를 옮겨 일반 배치가 통로에 걸리면 → 맞춤 배치(통로 자동) 또는 통로 기둥 0 인 배치', () => {
    for (const off of [500, 1500, 2000, 3000, 4500]) {
      const s = aligned((x) => Object.assign(x.columns, { offsetXMm: off, offsetZMm: 1000 }))
      const r = ok(s)
      expect(['aligned', 'clear']).toContain(r.alignMode)
      expect(r.aisleColumnHits).toBe(0)
      expect(r.blockedByAislePerLevel).toBe(0)
      expect(r.geometry.slots.length * r.levels).toBe(r.total)
      noColumnInAisle(r)
      // 규칙 끄면(일반) 같은 설정에서 통로 기둥이 생기는 경우가 있어야 이 테스트가 의미 있음
    }
    const free = ok(withCols((x) => Object.assign(x.columns, { offsetXMm: 2000, offsetZMm: 1000, spanXMm: 11000, spanZMm: 11000 })))
    expect(free.aisleColumnHits).toBeGreaterThan(0)
  })
  it('맞춤 배치 통로폭 계산: 11m → 3,300 · 10m → 7,800 · 5m → 불가', () => {
    const s = defaultScenario()
    const spec = deriveRackSpec(s.pallet, s.rack, s.clearance)
    const frame = (span: number) =>
      makeFrame('alongL', 57495, 114990, 48104.6, 96209.2, { ...s.columns, enabled: true, spanXMm: span }, s.clearance)
    expect(alignedRows(frame(11000), spec, 3300, 150)?.aisleMm).toBeCloseTo(3300, 6)
    expect(alignedRows(frame(10000), spec, 3300, 150)?.aisleMm).toBeCloseTo(7800, 6)
    expect(alignedRows(frame(5000), spec, 3300, 150)).toBeNull()
  })
  it('간격 4m: 통로 기둥 없는 배치를 못 만들면 일반 배치 + 경고', () => {
    const s = aligned((x) => Object.assign(x.columns, { spanXMm: 4000, spanZMm: 11000 }))
    const r = ok(s)
    expect(r.alignMode).toBe('failed')
    expect(calculate(s).issues.some((i) => i.message.includes('통로에 기둥이 없는 배치를 만들 수 없어'))).toBe(true)
  })
  it('방향 전환 대칭 (맞춤 배치)', () => {
    const a = aligned((s) => {
      s.warehouse.sizeMode = 'dims'
      s.warehouse.widthM = 60
      s.warehouse.lengthM = 110
      Object.assign(s.columns, { offsetXMm: 0, spanXMm: 11000, offsetZMm: 3000, spanZMm: 12000 })
      s.goal.orientation = 'alongW'
    })
    const b = aligned((s) => {
      s.warehouse.sizeMode = 'dims'
      s.warehouse.widthM = 110
      s.warehouse.lengthM = 60
      Object.assign(s.columns, { offsetXMm: 3000, spanXMm: 12000, offsetZMm: 0, spanZMm: 11000 })
    })
    expect(ok(a).total).toBe(ok(b).total)
    expect(ok(a).aisleUsedMm).toBeCloseTo(ok(b).aisleUsedMm, 6)
  })
  it('맞춤 배치 수량 ≤ 기둥 없음 수량 (역산 하한의 전제) — 1~3,000평', () => {
    const a = defaultScenario()
    const b = aligned()
    for (let p = 1; p <= 3000; p++) expect(totalAt(b, p)).toBeLessThanOrEqual(totalAt(a, p))
  })
  it('역산 최소성 (맞춤 배치)', () => {
    const s = aligned((x) => {
      x.goal.mode = 'qtyToArea'
      x.goal.targetPallets = 4000
    })
    const r = reverseSearch(s)
    expect(r.status).toBe('ok')
    expect(totalAt(s, r.areaPyeong)).toBeGreaterThanOrEqual(4000)
    for (let p = r.lowerBoundPyeong; p < r.areaPyeong; p++) expect(totalAt(s, p)).toBeLessThan(4000)
  })
})

describe('교행 통로', () => {
  const cross = () => {
    const s = defaultScenario()
    s.clearance.crossAisleEnabled = true
    return s
  }
  it('끔이면 원본과 같다', () => {
    expect(ok(defaultScenario()).runs).toBe(1)
  })
  it('켬: 랙 구역 세로 96.2m, 최대 40m → 구간 3개·통로 2개, 구간당 22자리 → 4,224', () => {
    const r = ok(cross())
    expect(r.runs).toBe(3)
    expect(r.crossAisleCount).toBe(2)
    expect(r.runLengthMm).toBeCloseTo((96209.2 - 6600) / 3, 0)
    expect(r.slots).toBe(66)
    expect(r.total).toBe(16 * 66 * 4)
    expect(r.geometry.rows.length).toBe(16 * 3)
    expect(r.geometry.crossAisles.length).toBe(2)
    expect(r.geometry.slots.length * r.levels).toBe(r.total)
  })
  it('교행 통로를 켜도 수량이 늘지 않는다 (역산 하한의 전제) — 1~3,000평', () => {
    const a = defaultScenario()
    const b = cross()
    for (let p = 1; p <= 3000; p++) expect(totalAt(b, p)).toBeLessThanOrEqual(totalAt(a, p))
  })
})

describe('벽쪽 끝 통로', () => {
  const endA = (f: (s: Scenario) => void = () => {}) => {
    const s = defaultScenario()
    s.clearance.endAisleEnabled = true
    f(s)
    return s
  }
  it('끔이면 원본과 같다 (4,736)', () => {
    expect(ok(defaultScenario()).endAisleMm).toBe(0)
  })
  it('켬 3,300: 줄 길이 96,209 − 3,300 → 71자리 → 16 × 71 × 4 = 4,544', () => {
    const r = ok(endA())
    expect(r.endAisleMm).toBe(3300)
    expect(r.slots).toBe(71)
    expect(r.total).toBe(16 * 71 * 4)
    expect(r.geometry.crossAisles[0]).toMatchObject({ z0: 0, z1: 3300 })
    expect(Math.min(...r.geometry.bays.map((b) => b.z0))).toBeGreaterThanOrEqual(3300)
    expect(r.geometry.slots.length * r.levels).toBe(r.total)
  })
  it('교행 통로와 함께: 구간 계산은 끝 통로를 뺀 길이로', () => {
    const r = ok(endA((s) => (s.clearance.crossAisleEnabled = true)))
    expect(r.runs).toBe(3)
    expect(r.crossAisleCount).toBe(2)
    expect(r.runLengthMm).toBeCloseTo((96209.2 - 3300 - 6600) / 3, 0)
    expect(r.geometry.crossAisles.length).toBe(3)
    expect(r.geometry.slots.length * r.levels).toBe(r.total)
  })
  it('랙 방향을 돌려도 끝 통로는 랙 줄의 시작 끝에', () => {
    const r = ok(endA((s) => (s.goal.orientation = 'alongW')))
    expect(r.geometry.crossAisles[0]).toMatchObject({ x0: 0, x1: 3300 })
  })
  it('역산 최소성 (끝 통로)', () => {
    const s = endA((x) => {
      x.goal.mode = 'qtyToArea'
      x.goal.targetPallets = 4736
    })
    const r = reverseSearch(s)
    expect(r.status).toBe('ok')
    expect(totalAt(s, r.areaPyeong)).toBeGreaterThanOrEqual(4736)
    for (let p = r.lowerBoundPyeong; p < r.areaPyeong; p++) expect(totalAt(s, p)).toBeLessThan(4736)
  })
})

describe('역산 (수량 → 필요 면적)', () => {
  const qty = (target: number, f: (s: Scenario) => void = () => {}) => {
    const s = defaultScenario()
    s.goal.mode = 'qtyToArea'
    s.goal.targetPallets = target
    f(s)
    return s
  }
  it('기둥 없음: 목표 4,736 → 최소 면적 A (A ≥ 목표, A−1 < 목표), 2,000평 이하', () => {
    const s = qty(4736)
    const r = reverseSearch(s)
    expect(r.status).toBe('ok')
    expect(r.exact).toBe(true)
    expect(r.areaPyeong).toBeLessThanOrEqual(2000)
    expect(totalAt(s, r.areaPyeong)).toBeGreaterThanOrEqual(4736)
    expect(totalAt(s, r.areaPyeong - 1)).toBeLessThan(4736)
    expect(r.totalAtArea).toBe(ok(scenarioAtArea(s, r.areaPyeong)).total)
  })
  it('면적이 늘면 수량이 줄지 않는다 (이분 탐색의 전제) — 1~5,000평', () => {
    const variants: ((s: Scenario) => void)[] = [
      () => {},
      (s) => {
        s.warehouse.ratioL = 1
      },
      (s) => {
        s.clearance.aisleMm = 2800
        s.goal.orientation = 'alongW'
      },
    ]
    for (const v of variants) {
      const s = defaultScenario()
      v(s)
      let prev = 0
      for (let p = 1; p <= 5000; p++) {
        const t = totalAt(s, p)
        expect(t).toBeGreaterThanOrEqual(prev)
        prev = t
      }
    }
  })
  it('기둥 있음: 탐색 구간 [하한, A−1] 전부 목표 미달 → 최소', () => {
    const s = qty(3000, (x) => (x.columns.enabled = true))
    const r = reverseSearch(s)
    expect(r.status).toBe('ok')
    expect(r.exact).toBe(true)
    expect(totalAt(s, r.areaPyeong)).toBeGreaterThanOrEqual(3000)
    for (let p = r.lowerBoundPyeong; p < r.areaPyeong; p++) expect(totalAt(s, p)).toBeLessThan(3000)
  })
  it('교행 통로 있음: 최소', () => {
    const s = qty(6000, (x) => (x.clearance.crossAisleEnabled = true))
    const r = reverseSearch(s)
    expect(r.status).toBe('ok')
    for (let p = r.lowerBoundPyeong; p < r.areaPyeong; p++) expect(totalAt(s, p)).toBeLessThan(6000)
  })
  it('가로×세로 입력이면 그 비율로 역산', () => {
    const s = qty(4736, (x) => {
      x.warehouse.sizeMode = 'dims'
      x.warehouse.widthM = 50
      x.warehouse.lengthM = 150
    })
    const r = reverseSearch(s)
    expect(r.buildingLm / r.buildingWm).toBeCloseTo(3, 6)
  })
  it('가드 — 적재 불가 · 달성 불가 · 입력 오류', () => {
    expect(reverseSearch(qty(100, (x) => (x.pallet.cargoHeightMm = 9000))).status).toBe('noLevels')
    expect(reverseSearch(qty(1_000_000)).status).toBe('unreachable')
    expect(reverseSearch(qty(0)).status).toBe('invalid')
  })
})

describe('연결형 칸당 파렛트 수 (유로 3개)', () => {
  const eur = (f?: (s: Scenario) => void) => {
    const s = defaultScenario()
    const p = PALLET_PRESETS.EUR
    Object.assign(s.pallet, { preset: 'EUR', widthMm: p.widthMm, depthMm: p.depthMm, palletHeightMm: p.palletHeightMm })
    s.rack.palletsPerBay = p.perBay
    f?.(s)
    return s
  }
  it('유로 프리셋은 칸당 3개, T11·T12 는 2개', () => {
    expect(PALLET_PRESETS.EUR.perBay).toBe(3)
    expect(PALLET_PRESETS.T11.perBay).toBe(2)
    expect(PALLET_PRESETS.T12.perBay).toBe(2)
  })
  it('자동 칸 폭 = 3×800 + 4×100 + 85 = 2,885', () => {
    const s = eur()
    expect(deriveRackSpec(s.pallet, s.rack, s.clearance).conBayMm).toBe(2885)
  })
  it('세로 자리 = 연결형 칸 수 × 3 + 독립형', () => {
    const r = ok(eur())
    const sc = r.slotCases.find((c) => c.selected)!
    expect(sc.connectedCount).toBe(sc.repeatCount * 3)
    expect(r.slots).toBe(sc.total)
    // 도형도 같은 자리 수
    expect(r.geometry.slots.length).toBe(r.grossPerLevel)
  })
  it('기본(칸당 2개) 결과는 그대로 4,736', () => {
    expect(ok(defaultScenario()).total).toBe(4736)
  })
  it('직접 입력 칸 폭이 좁으면 — 안 들어가면 오류, 75mm 미만이면 경고', () => {
    const manual = (con: number) =>
      eur((s) => {
        s.rack.planMode = 'manual'
        s.rack.manualIndBayMm = 1100
        s.rack.manualConBayMm = con
      })
    expect(codes(manual(2400))).toContain('BAY_FIT') // 3×800 + 85 > 2,400
    const warn = calculate(manual(2685)) // (2,685 − 85 − 2,400) ÷ 4 = 50
    expect(warn.ok).toBe(true)
    const w = warn.issues.find((i) => i.code === 'BAY_GAP' && i.field === 'rack.manualConBayMm')!
    expect(w.message).toContain('50mm')
    expect(w.fix).toContain('2,785') // 3×800 + 4×75 + 85
    expect(w.fix).toContain('칸당 2개')
    expect(codes(manual(2785)).filter((c) => c === 'BAY_GAP' )).toHaveLength(0)
  })
  it('자동 모드 좌우 여유 75 미만이면 경고', () => {
    expect(codes(eur((s) => (s.rack.sideGapMm = 60)))).toContain('BAY_GAP')
    expect(codes(eur((s) => (s.rack.sideGapMm = 75)))).not.toContain('BAY_GAP')
  })
  it('칸당 개수 범위 검사', () => {
    expect(codes(eur((s) => (s.rack.palletsPerBay = 0)))).toContain('RANGE')
    expect(codes(eur((s) => (s.rack.palletsPerBay = 5)))).toContain('RANGE')
  })
})

describe('확인 필요 경고 (팝업)', () => {
  it('교행 통로 없이 줄이 최대 연속 길이보다 길면 LONG_RUN', () => {
    const i = calculate(defaultScenario()).issues.find((x) => x.code === 'LONG_RUN')!
    expect(i.field).toBe('clearance.crossAisleEnabled')
    const on = defaultScenario()
    on.clearance.crossAisleEnabled = true
    expect(codes(on)).not.toContain('LONG_RUN')
  })
  it('적재물 ~ 빔 여유 100 미만이면 LOAD_GAP', () => {
    const s = defaultScenario()
    s.clearance.loadToBeamMm = 80
    expect(codes(s)).toContain('LOAD_GAP')
    expect(codes(defaultScenario())).not.toContain('LOAD_GAP')
  })
  it('모든 경고에 입력칸 연결(field)이 있다', () => {
    const s = defaultScenario()
    s.clearance.loadToBeamMm = 80
    s.rack.sideGapMm = 50
    s.rack.heightMm = 9500
    for (const i of calculate(s).issues) expect(i.field, i.code).toBeTruthy()
  })
})
