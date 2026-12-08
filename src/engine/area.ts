import type { AreaUnit, Warehouse } from './types'

/** 1평 = 3.30579 ㎡ (참고 계산표와 같은 값). 단위 변환은 이 파일에서만 한다. */
export const M2_PER_PYEONG = 3.30579

export function toM2(value: number, unit: AreaUnit): number {
  return unit === 'pyeong' ? value * M2_PER_PYEONG : value
}

export function toPyeong(m2: number): number {
  return m2 / M2_PER_PYEONG
}

/** 면적 단위를 바꿀 때 같은 면적이 되도록 숫자를 변환 */
export function convertAreaValue(value: number, from: AreaUnit, to: AreaUnit): number {
  if (from === to) return value
  return to === 'm2' ? value * M2_PER_PYEONG : value / M2_PER_PYEONG
}

export interface AreaResult {
  areaM2: number
  areaPyeong: number
  /** 창고 가로·세로 (m) */
  buildingWm: number
  buildingLm: number
  floorAreaM2: number
  rackAreaM2: number
  /** 랙 구역 가로·세로 (mm) — 창고와 같은 비율로 축소 */
  rackZoneWmm: number
  rackZoneLmm: number
}

export function computeArea(wh: Warehouse): AreaResult {
  let areaM2: number
  let buildingWm: number
  let buildingLm: number
  if (wh.sizeMode === 'dims') {
    buildingWm = wh.widthM
    buildingLm = wh.lengthM
    areaM2 = buildingWm * buildingLm
  } else {
    areaM2 = toM2(wh.areaValue, wh.areaUnit)
    // 의도적 보정: 원본은 가로 비율 1 을 전제로 SQRT(면적/(가로비·세로비)). 가로비 ≠ 1 도 맞도록 × 가로비
    const k = Math.sqrt(areaM2 / (wh.ratioW * wh.ratioL))
    buildingWm = k * wh.ratioW
    buildingLm = k * wh.ratioL
  }
  // 보관 : 평치 비율 (데드스페이스는 두지 않음 — 2026-12-08 사용자 지정)
  const rackShare = wh.storageShare / (wh.storageShare + wh.floorShare)
  const scale = Math.sqrt(rackShare)
  return {
    areaM2,
    areaPyeong: toPyeong(areaM2),
    buildingWm,
    buildingLm,
    floorAreaM2: areaM2 * (1 - rackShare),
    rackAreaM2: areaM2 * rackShare,
    rackZoneWmm: buildingWm * scale * 1000,
    rackZoneLmm: buildingLm * scale * 1000,
  }
}
