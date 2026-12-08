import { loadHeightOf, type Clearance, type Pallet, type RackSpecInput, type Warehouse } from './types'
import { intFloor } from './util'

export interface LevelsResult {
  pitchMm: number
  effectiveHeightMm: number
  byHeight: number
  byRack: number
  /** 자동 단수 = min(최대 단수, 높이 한계, 랙 높이 한계) */
  levels: number
}

/**
 * 단수 (의도적 보정). 1단은 바닥, 로드빔 = 단수 − 1.
 * N단 최상단 적재물 윗면 = (N−1)×단피치 + 적재높이 ≤ 창고높이 − 천장여유
 * 랙 높이 한계: (N−1)×단피치 ≤ 랙높이 − 빔높이  (최상단 빔 위로 빔 높이만큼 업라이트를 남기는 보수적 기준)
 */
export function computeLevels(wh: Warehouse, pallet: Pallet, rack: RackSpecInput, cl: Clearance): LevelsResult {
  const load = loadHeightOf(pallet)
  const pitchMm = load + cl.loadToBeamMm + rack.beamHeightMm
  const effectiveHeightMm = wh.heightMm - wh.ceilingClearMm
  const byHeight = effectiveHeightMm < load ? 0 : 1 + intFloor((effectiveHeightMm - load) / pitchMm)
  const byRack = rack.heightMm < rack.beamHeightMm ? 1 : 1 + intFloor((rack.heightMm - rack.beamHeightMm) / pitchMm)
  return {
    pitchMm,
    effectiveHeightMm,
    byHeight,
    byRack,
    levels: Math.max(0, Math.min(rack.maxLevels, byHeight, byRack)),
  }
}
