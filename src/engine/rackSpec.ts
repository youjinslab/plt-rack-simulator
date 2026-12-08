import type { Clearance, Pallet, RackSpec, RackSpecInput } from './types'

/**
 * 랙 평면 규격.
 * auto: 독립형 칸폭 = 파렛트가로 + 2×좌우여유 + 업라이트, 연결형 칸폭 = 2×파렛트가로 + 3×좌우여유 + 업라이트,
 *       랙 깊이 = 파렛트세로 − 2×앞뒤돌출. 기본값 1,100 → 1,385 / 2,585 / 1,000.
 * manual: 직접 입력한 값.
 */
export function deriveRackSpec(pallet: Pallet, rack: RackSpecInput, cl: Clearance): RackSpec {
  const auto = rack.planMode === 'auto'
  const indBayMm = auto ? pallet.widthMm + 2 * rack.sideGapMm + rack.uprightMm : rack.manualIndBayMm
  const n = rack.palletsPerBay
  const conBayMm = auto ? n * pallet.widthMm + (n + 1) * rack.sideGapMm + rack.uprightMm : rack.manualConBayMm
  const depthMm = auto ? pallet.depthMm - 2 * rack.overhangMm : rack.manualDepthMm
  return {
    indBayMm,
    conBayMm,
    depthMm,
    b2bDepthMm: 2 * depthMm + cl.backToBackMm,
    uprightMm: rack.uprightMm,
    perConBay: n,
  }
}
