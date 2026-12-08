import type { Frame, ComboEval } from './layout'
import { centersRange } from './layout'
import type { ColumnGrid, Geometry, Orientation, RackSpec, Rect } from './types'

/**
 * 계산 좌표계(frame): x = 랙 줄이 반복되는 방향(통로를 가로지름), z = 랙 줄이 이어지는 방향.
 * 창고 좌표계(world): x = 창고 가로 W, z = 창고 세로 L.
 * alongL 이면 두 좌표계가 같고, alongW 이면 x·z 를 바꾼다.
 */
export function toWorld(r: Rect, o: Orientation): Rect {
  return o === 'alongL' ? r : { x0: r.z0, x1: r.z1, z0: r.x0, z1: r.x1 }
}

interface BuildInput {
  frame: Frame
  combo: ComboEval
  spec: RackSpec
  columns: ColumnGrid
  floorAreaM2: number
  palletWidthMm: number
  palletDepthMm: number
}

/** 2D·3D 가 함께 쓰는 도형 (world, mm). 수량에 들어간 자리만 slots 에 넣는다. */
export function buildGeometry(g: BuildInput): Geometry {
  const { frame: f, combo: c } = g
  const o = f.o
  const W = (r: Rect) => toWorld(r, o)
  const deduct = !!f.grid?.deduct
  const nb = c.baysZ.length

  // 칸 안 자리: 업라이트 반폭 다음에 여유·파렛트를 같은 간격으로
  const slotZ = c.baysZ.map((b) => {
    const k = b.kind === 'C' ? g.spec.perConBay : 1
    const gap = (b.z1 - b.z0 - g.spec.uprightMm - k * g.palletWidthMm) / (k + 1)
    const out: { z0: number; z1: number }[] = []
    for (let i = 0; i < k; i++) {
      const s0 = b.z0 + g.spec.uprightMm / 2 + gap + i * (g.palletWidthMm + gap)
      out.push({ z0: s0, z1: s0 + g.palletWidthMm })
    }
    return out
  })

  const rows: Rect[] = []
  const bays: Geometry['bays'] = []
  const slots: Rect[] = []
  const removedBays: Rect[] = []
  const blockedBays: Rect[] = []
  const over = (g.palletDepthMm - g.spec.depthMm) / 2

  // 교행 구간마다 줄 띠
  const runSpans: { z0: number; z1: number }[] = []
  for (const b of c.baysZ) {
    const last = runSpans[b.run]
    if (!last) runSpans[b.run] = { z0: b.z0, z1: b.z1 }
    else last.z1 = b.z1
  }

  c.rowsX.forEach((r, ri) => {
    for (const s of runSpans) if (s) rows.push(W({ x0: r.x0, x1: r.x1, z0: s.z0, z1: s.z1 }))
    c.baysZ.forEach((b, bi) => {
      const rect = { x0: r.x0, x1: r.x1, z0: b.z0, z1: b.z1 }
      if (c.rowHit[ri] && c.bayHit[bi]) {
        removedBays.push(W(rect))
        return
      }
      const isBlocked = c.blockedKeys.has(ri * nb + bi)
      if (isBlocked) blockedBays.push(W(rect))
      bays.push({ ...W(rect), kind: b.kind })
      if (isBlocked && deduct) return
      for (const s of slotZ[bi]) slots.push(W({ x0: r.x0 - over, x1: r.x1 + over, z0: s.z0, z1: s.z1 }))
    })
  })

  const building = o === 'alongL' ? { w: f.bW, l: f.bL } : { w: f.bL, l: f.bW }
  const rackZone = W({ x0: 0, x1: f.zoneW, z0: 0, z1: f.zoneL })
  return {
    building,
    rackZone,
    // 평치·데드·기둥은 건물에 속하므로 랙 방향과 무관하게 창고 좌표계에서 만든다
    zones: buildZones(building.w, building.l, rackZone.x1, rackZone.z1, g.floorAreaM2),
    aisles: c.aislesX.map((a) => W({ x0: a.x0, x1: a.x1, z0: 0, z1: f.zoneL })),
    crossAisles: c.crossZ.map((z) => W({ x0: 0, x1: f.zoneW, z0: z.z0, z1: z.z1 })),
    columns: buildColumns(g.columns, building.w, building.l),
    removedBays,
    blockedBays,
    rows,
    bays,
    slots,
  }
}

/** 창고 안쪽 기둥 (world). 외벽선 위 기둥은 벽 속으로 보고 제외 */
export function buildColumns(cg: ColumnGrid, bw: number, bl: number): Rect[] {
  if (!cg.enabled) return []
  const xr = centersRange(0, bw, cg.offsetXMm, cg.spanXMm, bw)
  const zr = centersRange(0, bl, cg.offsetZMm, cg.spanZMm, bl)
  if (!xr || !zr) return []
  const out: Rect[] = []
  for (let i = xr[0]; i <= xr[1]; i++) {
    const x = cg.offsetXMm + i * cg.spanXMm
    for (let k = zr[0]; k <= zr[1]; k++) {
      const z = cg.offsetZMm + k * cg.spanZMm
      out.push({ x0: x - cg.sizeXMm / 2, x1: x + cg.sizeXMm / 2, z0: z - cg.sizeZMm / 2, z1: z + cg.sizeZMm / 2 })
    }
  }
  return out
}

/** 창고 안쪽 기둥 수 (그리기 전에 상한 확인용) */
export function countColumns(cg: ColumnGrid, bw: number, bl: number): number {
  if (!cg.enabled) return 0
  const xr = centersRange(0, bw, cg.offsetXMm, cg.spanXMm, bw)
  const zr = centersRange(0, bl, cg.offsetZMm, cg.spanZMm, bl)
  return xr && zr ? (xr[1] - xr[0] + 1) * (zr[1] - zr[0] + 1) : 0
}

/**
 * (창고 좌표계) 랙 구역 바깥 L자를 평치로 칠한다 (비율 축소 가정의 시각화). 데드스페이스는 두지 않으므로
 * L자 면적 = 평치 면적. 오른쪽 띠부터, 넘치면 위쪽 띠로.
 */
function buildZones(bW: number, bL: number, zW: number, zL: number, floorAreaM2: number): (Rect & { kind: 'floor' })[] {
  const out: (Rect & { kind: 'floor' })[] = []
  const rightW = bW - zW
  const topL = bL - zL
  let floorLeft = floorAreaM2 * 1e6 // mm²

  if (rightW > 0) {
    const used = Math.min(floorLeft, rightW * bL)
    const t = used / bL
    if (t > 0) out.push({ x0: zW, x1: zW + t, z0: 0, z1: bL, kind: 'floor' })
    floorLeft -= used
  }
  if (topL > 0 && zW > 0) {
    const s = Math.min(floorLeft / zW, topL)
    if (s > 0) out.push({ x0: 0, x1: zW, z0: zL, z1: zL + s, kind: 'floor' })
  }
  return out
}
