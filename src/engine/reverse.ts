import { computeArea, M2_PER_PYEONG } from './area'
import { computeCore } from './index'
import { computeLevels } from './levels'
import { LIMITS, validate } from './validate'
import type { Scenario } from './types'

export interface ReverseResult {
  status: 'ok' | 'unreachable' | 'noLevels' | 'invalid'
  /** 필요 면적 (평, 정수 — 1평 단위로 올림) */
  areaPyeong: number
  areaM2: number
  buildingWm: number
  buildingLm: number
  /** 그 면적에서의 정방향 총 PLT (목표 이상) */
  totalAtArea: number
  /** true = 최소 면적이 보장됨 */
  exact: boolean
  iterations: number
  lowerBoundPyeong: number
}

const SCAN_CAP = 20_000

/** 같은 비율로 면적만 바꾼 정방향 설정 */
export function scenarioAtArea(s: Scenario, pyeong: number): Scenario {
  const wh = s.warehouse
  const dims = wh.sizeMode === 'dims'
  return {
    ...s,
    warehouse: {
      ...wh,
      sizeMode: 'area',
      areaUnit: 'pyeong',
      areaValue: pyeong,
      ratioW: dims ? wh.widthM : wh.ratioW,
      ratioL: dims ? wh.lengthM : wh.ratioL,
    },
    goal: { ...s.goal, mode: 'areaToQty' },
  }
}

export function totalAt(s: Scenario, pyeong: number): number {
  return computeCore(scenarioAtArea(s, pyeong)).total
}

/**
 * 목표 PLT 를 담는 최소 면적(평, 1평 단위).
 * - 기둥·교행 통로·벽쪽 끝 통로가 없으면 면적이 늘수록 수량이 줄지 않으므로 이분 탐색으로 정확한 최소값.
 * - 있으면 수량이 줄 수 있으므로, 둘 다 끈 결과(항상 하한)부터 1평씩 올려 찾는다.
 */
export function reverseSearch(s: Scenario): ReverseResult {
  const base: ReverseResult = {
    status: 'invalid',
    areaPyeong: NaN,
    areaM2: NaN,
    buildingWm: NaN,
    buildingLm: NaN,
    totalAtArea: 0,
    exact: false,
    iterations: 0,
    lowerBoundPyeong: NaN,
  }
  if (validate(s).some((i) => i.level === 'error')) return base
  const target = s.goal.targetPallets
  const lv = computeLevels(s.warehouse, s.pallet, s.rack, s.clearance)
  const levels = s.goal.levelsMode === 'manual' ? s.goal.levelsManual : lv.levels
  if (levels <= 0) return { ...base, status: 'noLevels' }

  const MAX = LIMITS.maxPyeong
  let iterations = 0
  const plain: Scenario = {
    ...s,
    columns: { ...s.columns, enabled: false },
    clearance: { ...s.clearance, crossAisleEnabled: false, endAisleEnabled: false },
  }
  const fPlain = (p: number) => {
    iterations++
    return totalAt(plain, p)
  }
  if (fPlain(MAX) < target) return { ...base, status: 'unreachable', iterations }
  let lo = 1
  let hi = MAX
  while (lo < hi) {
    const mid = Math.floor((lo + hi) / 2)
    if (fPlain(mid) >= target) hi = mid
    else lo = mid + 1
  }
  const lower = lo
  const finish = (p: number, total: number, exact: boolean): ReverseResult => {
    const a = computeArea(scenarioAtArea(s, p).warehouse)
    return {
      status: 'ok',
      areaPyeong: p,
      areaM2: p * M2_PER_PYEONG,
      buildingWm: a.buildingWm,
      buildingLm: a.buildingLm,
      totalAtArea: total,
      exact,
      iterations,
      lowerBoundPyeong: lower,
    }
  }
  if (!s.columns.enabled && !s.clearance.crossAisleEnabled && !s.clearance.endAisleEnabled) return finish(lower, fPlain(lower), true)

  // 기둥·교행 통로: 하한부터 1평씩
  let p = lower
  for (; p <= MAX && p < lower + SCAN_CAP; p++) {
    iterations++
    const t = totalAt(s, p)
    if (t >= target) return finish(p, t, true)
  }
  // 한도를 넘으면 0.5% 간격으로 성기게 찾는다 (최소 보장 안 됨)
  while (p <= MAX) {
    iterations++
    const t = totalAt(s, p)
    if (t >= target) return finish(p, t, false)
    p += Math.max(1, Math.ceil(p * 0.005))
  }
  return { ...base, status: 'unreachable', iterations, lowerBoundPyeong: lower }
}
