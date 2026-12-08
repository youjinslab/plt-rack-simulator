import { rowCases, rowSequence, slotCases, slotSequence } from './cases'
import type { Clearance, ColumnGrid, LayoutCase, Orientation, RackSpec, RowCaseId, Segment, SlotCaseId } from './types'
import { intFloor } from './util'

/**
 * 배치 평가 — 수량만 세는 가벼운 경로. 칸·자리 사각형 목록은 만들지 않는다(그건 geometry.ts).
 * 좌표는 계산 좌표계(frame, mm): x = 통로를 가로지르는 방향, z = 랙 줄이 이어지는 방향.
 */

export interface FrameGrid {
  offX: number
  spanX: number
  sizeX: number
  offZ: number
  spanZ: number
  sizeZ: number
  gap: number
  margin: number
  deduct: boolean
  align: boolean
}

export interface Frame {
  o: Orientation
  /** 창고 크기 (frame, mm) */
  bW: number
  bL: number
  /** 랙 구역 크기 (frame, mm) — 원점 모서리에 놓인다 */
  zoneW: number
  zoneL: number
  grid: FrameGrid | null
  runs: number
  runLen: number
  crossW: number
  /** 벽쪽 끝 통로 폭 — 랙 줄은 z = zStart 부터 시작 */
  zStart: number
}

/** 기둥은 창고에 고정된 격자(world)로 정의하고, alongW 면 가로·세로 값을 바꿔 frame 으로 옮긴다 */
export function makeFrame(
  o: Orientation,
  buildingWmm: number,
  buildingLmm: number,
  zoneWmm: number,
  zoneLmm: number,
  cols: ColumnGrid,
  cl: Clearance,
): Frame {
  const along = o === 'alongL'
  const bW = along ? buildingWmm : buildingLmm
  const bL = along ? buildingLmm : buildingWmm
  const zoneW = along ? zoneWmm : zoneLmm
  const zoneL = along ? zoneLmm : zoneWmm
  const grid: FrameGrid | null = cols.enabled
    ? {
        offX: along ? cols.offsetXMm : cols.offsetZMm,
        spanX: along ? cols.spanXMm : cols.spanZMm,
        sizeX: along ? cols.sizeXMm : cols.sizeZMm,
        offZ: along ? cols.offsetZMm : cols.offsetXMm,
        spanZ: along ? cols.spanZMm : cols.spanXMm,
        sizeZ: along ? cols.sizeZMm : cols.sizeXMm,
        gap: cols.rackGapMm,
        margin: cols.aisleBlockMarginMm,
        deduct: cols.aisleBlockMode === 'deduct',
        align: cols.alignToColumns,
      }
    : null
  const zStart = cl.endAisleEnabled ? Math.min(cl.endAisleMm, zoneL) : 0
  const { runs, runLen } = computeRuns(zoneL - zStart, cl)
  return { o, bW, bL, zoneW, zoneL, grid, runs, runLen, crossW: cl.crossAisleEnabled ? cl.crossAisleMm : 0, zStart }
}

/** 교행 통로: 각 구간이 최대 연속 길이 이하가 되는 최소 통로 수 */
export function computeRuns(zoneL: number, cl: Clearance): { runs: number; runLen: number } {
  if (!cl.crossAisleEnabled || zoneL <= cl.maxRunMm) return { runs: 1, runLen: zoneL }
  let k = 1
  const kMax = Math.ceil(zoneL / cl.maxRunMm) + 1
  while (k < kMax && (zoneL - k * cl.crossAisleMm) / (k + 1) > cl.maxRunMm) k++
  return { runs: k + 1, runLen: Math.max(0, (zoneL - k * cl.crossAisleMm) / (k + 1)) }
}

/** 열린 구간 (lo, hi) 와 창고 안쪽 (0, extent) 에 중심이 들어가는 격자 번호 k 의 범위. 비었으면 null */
export function centersRange(lo: number, hi: number, off: number, span: number, extent: number): [number, number] | null {
  const a = Math.max(lo, 0)
  const b = Math.min(hi, extent)
  if (!(b > a)) return null
  const kmin = Math.floor((a - off) / span + 1e-9) + 1
  const kmax = Math.ceil((b - off) / span - 1e-9) - 1
  return kmin <= kmax ? [kmin, kmax] : null
}

export interface RowX {
  x0: number
  x1: number
  /** 이 줄이 맞닿은 통로 번호 (없으면 −1) */
  left: number
  right: number
}
export interface BayZ {
  z0: number
  z1: number
  kind: 'I' | 'C'
  run: number
}

export interface ComboEval {
  rowCase: LayoutCase<RowCaseId>
  slotCase: LayoutCase<SlotCaseId>
  rowsX: RowX[]
  aislesX: { x0: number; x1: number }[]
  baysZ: BayZ[]
  crossZ: { z0: number; z1: number }[]
  slotsAlongZ: number
  gross: number
  rowHit: boolean[]
  bayHit: boolean[]
  removed: number
  /** 접근 제한 칸 (행 번호 × 칸 수 + 칸 번호) */
  blockedKeys: Set<number>
  blocked: number
  net: number
  aisleColumnHits: number
  crossColumnHits: number
  minAisleClearMm: number
}


export function evaluateCombo(
  f: Frame,
  spec: RackSpec,
  aisleMm: number,
  wallMm: number,
  rowCase: LayoutCase<RowCaseId>,
  slotCase: LayoutCase<SlotCaseId>,
  /** true 면 접근 제한 칸 목록(blockedKeys)까지 만든다 — 도형용. 수량만 셀 때는 false */
  detail = false,
  /** 가로 배열을 직접 줄 때 (기둥 맞춤 배치) */
  rowSeqOverride?: Segment[],
): ComboEval {
  const slotsOf = (k: 'I' | 'C') => (k === 'C' ? spec.perConBay : 1)
  // 가로: 줄·통로 (통로 번호로 이웃 관계를 기록 — 좌표 비교 대신 순서 번호 사용)
  const rowsX: RowX[] = []
  const aislesX: { x0: number; x1: number }[] = []
  if (rowCase.total > 0 && slotCase.total > 0) {
    const seq =
      rowSeqOverride ?? rowSequence(rowCase.caseId as Exclude<RowCaseId, 'AL'>, rowCase.repeatCount, spec.depthMm, spec.b2bDepthMm, aisleMm, wallMm)
    const aisleIdx: number[] = []
    let x = 0
    seq.forEach((s, i) => {
      if (s.kind === 'A') {
        aisleIdx[i] = aislesX.length
        aislesX.push({ x0: x, x1: x + s.lengthMm })
      }
      x += s.lengthMm
    })
    const nb = (i: number) => (i >= 0 && i < seq.length && seq[i].kind === 'A' ? aisleIdx[i] : -1)
    x = 0
    seq.forEach((s, i) => {
      if (s.kind === 'S') rowsX.push({ x0: x, x1: x + s.lengthMm, left: nb(i - 1), right: nb(i + 1) })
      if (s.kind === 'B') {
        rowsX.push({ x0: x, x1: x + spec.depthMm, left: nb(i - 1), right: -1 })
        rowsX.push({ x0: x + s.lengthMm - spec.depthMm, x1: x + s.lengthMm, left: -1, right: nb(i + 1) })
      }
      x += s.lengthMm
    })
  }

  // 세로: 교행 구간마다 같은 자리 배열
  const baysZ: BayZ[] = []
  const crossZ: { z0: number; z1: number }[] = []
  if (rowsX.length) {
    const seq = slotSequence(slotCase.caseId, slotCase.repeatCount, spec.indBayMm, spec.conBayMm, wallMm)
    if (f.zStart > 0) crossZ.push({ z0: 0, z1: f.zStart })
    for (let r = 0; r < f.runs; r++) {
      let z = f.zStart + r * (f.runLen + f.crossW)
      for (const s of seq) {
        if (s.kind === 'I' || s.kind === 'C') baysZ.push({ z0: z, z1: z + s.lengthMm, kind: s.kind, run: r })
        z += s.lengthMm
      }
      if (r < f.runs - 1) {
        const c0 = f.zStart + (r + 1) * f.runLen + r * f.crossW
        crossZ.push({ z0: c0, z1: c0 + f.crossW })
      }
    }
  }
  const slotsAlongZ = baysZ.reduce((a, b) => a + slotsOf(b.kind), 0)
  const gross = rowsX.length * slotsAlongZ

  const rowHit = rowsX.map(() => false)
  const bayHit = baysZ.map(() => false)
  let removed = 0
  const blockedKeys = new Set<number>()
  let blocked = 0
  let aisleColumnHits = 0
  let crossColumnHits = 0
  let minAisleClearMm = Infinity

  const g = f.grid
  if (g && gross > 0) {
    const hx = g.sizeX / 2 + g.gap
    const hz = g.sizeZ / 2 + g.gap
    rowsX.forEach((r, i) => (rowHit[i] = centersRange(r.x0 - hx, r.x1 + hx, g.offX, g.spanX, f.bW) !== null))
    baysZ.forEach((b, i) => (bayHit[i] = centersRange(b.z0 - hz, b.z1 + hz, g.offZ, g.spanZ, f.bL) !== null))
    const rowsHitN = rowHit.filter(Boolean).length
    const hitBaySlots = baysZ.reduce((a, b, i) => a + (bayHit[i] ? slotsOf(b.kind) : 0), 0)
    removed = rowsHitN * hitBaySlots

    // 통로 침범 기둥 — 격자라 어느 통로든 기둥 z 위치는 같다.
    // 기둥 앞뒤 margin 안에 걸린 칸(z 마스크)을 한 번 구하고, 기둥이 들어온 통로에 닿은 줄에만 적용한다.
    const sx2 = g.sizeX / 2
    const sz2 = g.sizeZ / 2
    const zr = centersRange(-sz2, f.zoneL + sz2, g.offZ, g.spanZ, f.bL)
    const blockedRows = new Set<number>()
    if (zr) {
      aislesX.forEach((a, ai) => {
        const xr = centersRange(a.x0 - sx2, a.x1 + sx2, g.offX, g.spanX, f.bW)
        if (!xr) return
        aisleColumnHits += (xr[1] - xr[0] + 1) * (zr[1] - zr[0] + 1)
        for (let k = xr[0]; k <= xr[1]; k++) {
          const xc = g.offX + k * g.spanX
          minAisleClearMm = Math.min(minAisleClearMm, Math.max(0, Math.max(xc - sx2 - a.x0, a.x1 - (xc + sx2))))
        }
        rowsX.forEach((r, ri) => (r.left === ai || r.right === ai) && blockedRows.add(ri))
      })
    }
    if (zr && blockedRows.size) {
      const zMask = baysZ.map(() => false)
      for (let k = zr[0]; k <= zr[1]; k++) {
        const zc = g.offZ + k * g.spanZ
        const lo = zc - sz2 - g.margin
        const hi = zc + sz2 + g.margin
        for (let bi = firstBayEndingAfter(baysZ, lo); bi < baysZ.length && baysZ[bi].z0 < hi; bi++) zMask[bi] = true
      }
      let maskAll = 0
      let maskNotHit = 0
      zMask.forEach((m, bi) => {
        if (!m) return
        maskAll += slotsOf(baysZ[bi].kind)
        if (!bayHit[bi]) maskNotHit += slotsOf(baysZ[bi].kind)
      })
      for (const ri of blockedRows) {
        blocked += rowHit[ri] ? maskNotHit : maskAll
        if (detail) zMask.forEach((m, bi) => m && !(rowHit[ri] && bayHit[bi]) && blockedKeys.add(ri * baysZ.length + bi))
      }
    }
    // 교행 통로 침범 기둥 — 경고만
    const xrAll = centersRange(-sx2, f.zoneW + sx2, g.offX, g.spanX, f.bW)
    for (const c of crossZ) {
      const zc = centersRange(c.z0 - sz2, c.z1 + sz2, g.offZ, g.spanZ, f.bL)
      if (zc && xrAll) crossColumnHits += (zc[1] - zc[0] + 1) * (xrAll[1] - xrAll[0] + 1)
    }
  }

  const net = gross - removed - (g && g.deduct ? blocked : 0)
  return {
    rowCase,
    slotCase,
    rowsX,
    aislesX,
    baysZ,
    crossZ,
    slotsAlongZ,
    gross,
    rowHit,
    bayHit,
    removed,
    blockedKeys,
    blocked,
    net,
    aisleColumnHits,
    crossColumnHits,
    minAisleClearMm,
  }
}

function firstBayEndingAfter(bays: BayZ[], z: number): number {
  let lo = 0
  let hi = bays.length
  while (lo < hi) {
    const mid = (lo + hi) >> 1
    if (bays[mid].z1 <= z) lo = mid + 1
    else hi = mid
  }
  return lo
}

export interface LayoutChoice {
  rc: LayoutCase<RowCaseId>[]
  sc: LayoutCase<SlotCaseId>[]
  best: ComboEval
  selectionByColumns: boolean
  alignMode: 'off' | 'aligned' | 'clear' | 'failed'
  aisleUsedMm: number
}

export interface AlignedRows {
  seq: Segment[]
  aisleMm: number
  modules: number
  rowCase: LayoutCase<RowCaseId>
}

/**
 * 기둥 맞춤 배치 (신규 규칙).
 * 기둥 가로 간격 안에 [등맞대기 랙 + 통로] 묶음을 n개 넣는다: 통로 = 간격/n − 등맞대기 깊이 ≥ 설정 통로폭 인 최대 n.
 * 등맞대기 랙 중심이 기둥 줄(과 그 사이 간격/n 지점)에 오므로 통로에는 기둥이 들어오지 않는다.
 * 양 끝은 통로 앞에 벽 여유 + 1열 랙이 들어가면 넣는다. 맞출 수 없으면 null.
 */
export function alignedRows(f: Frame, spec: RackSpec, aisleMin: number, wallMm: number): AlignedRows | null {
  const g = f.grid
  if (!g) return null
  const B = spec.b2bDepthMm
  const S = spec.depthMm
  const n = intFloor(g.spanX / (B + aisleMin))
  if (n < 1) return null
  const p = g.spanX / n
  const A = p - B
  const jmin = Math.ceil((B / 2 + A - g.offX) / p - 1e-9)
  const jmax = Math.floor((f.zoneW - B / 2 - A - g.offX) / p + 1e-9)
  if (jmin > jmax) return null
  const first = g.offX + jmin * p - B / 2 // 첫 등맞대기 랙 시작
  const last = g.offX + jmax * p + B / 2 // 마지막 등맞대기 랙 끝
  const seq: Segment[] = []
  let singles = 0
  const lead = first - A
  if (lead >= wallMm + S) {
    seq.push({ kind: 'wall', lengthMm: lead - S }, { kind: 'S', lengthMm: S })
    singles++
  } else if (lead > 0) seq.push({ kind: 'wall', lengthMm: lead })
  seq.push({ kind: 'A', lengthMm: A })
  for (let j = jmin; j <= jmax; j++) {
    seq.push({ kind: 'B', lengthMm: B }, { kind: 'A', lengthMm: A })
  }
  const trail = f.zoneW - (last + A)
  if (trail >= wallMm + S) {
    seq.push({ kind: 'S', lengthMm: S }, { kind: 'wall', lengthMm: trail - S })
    singles++
  } else if (trail > 0) seq.push({ kind: 'wall', lengthMm: trail })
  const nb = jmax - jmin + 1
  return {
    seq,
    aisleMm: A,
    modules: n,
    rowCase: {
      caseId: 'AL',
      label: '기둥 맞춤',
      fixedLengthMm: lead + trail + A,
      pitchMm: p,
      repeatCount: nb,
      connectedCount: nb * 2,
      independentCount: singles,
      total: nb * 2 + singles,
      selected: true,
    },
  }
}

/**
 * 배치 선택.
 * - 기둥 없음: 각 방향 최댓값 (원본 규칙).
 * - 기둥 + 맞춤 규칙(기본): "통로에 기둥이 없는" 배치만 후보로 — 통로폭 자동 맞춤 배치 + 일반 8조합 중 통로 기둥 0 인 것.
 *   그중 기둥 반영 후 수량이 가장 많은 배치. 후보가 없으면 일반 8조합 최선 + 경고(failed).
 * - 기둥 + 맞춤 끔: 가로 4 × 세로 2 조합을 기둥 반영 후 수량으로 비교 (동점이면 표 순서).
 */
export function chooseLayout(f: Frame, spec: RackSpec, aisleMm: number, wallMm: number, detail = false): LayoutChoice {
  const rc0 = rowCases(f.zoneW, spec.depthMm, spec.b2bDepthMm, aisleMm, wallMm)
  const sc0 = slotCases(f.runLen, spec.indBayMm, spec.conBayMm, wallMm, spec.perConBay)
  const sel = (rc: LayoutCase<RowCaseId>[], best: ComboEval) => ({
    sc: sc0.map((c) => ({ ...c, selected: c.caseId === best.slotCase.caseId })),
    rc: rc.map((c) => ({ ...c, selected: c.caseId === best.rowCase.caseId })),
  })

  if (!f.grid) {
    const best = evaluateCombo(f, spec, aisleMm, wallMm, rc0.find((c) => c.selected)!, sc0.find((c) => c.selected)!)
    return { ...sel(rc0, best), best, selectionByColumns: false, alignMode: 'off', aisleUsedMm: aisleMm }
  }

  // 일반 8조합 (동점이면 표 순서). 맞춤 규칙이면 통로 기둥 0 인 것만 따로 최선을 기록
  let free: ComboEval | null = null
  let clear: ComboEval | null = null
  for (const r of rc0) {
    for (const s of sc0) {
      const e = evaluateCombo(f, spec, aisleMm, wallMm, r, s)
      if (!free || e.net > free.net) free = e
      if (e.aisleColumnHits === 0 && e.gross > 0 && (!clear || e.net > clear.net)) clear = e
    }
  }

  if (!f.grid.align) {
    const best = detail ? evaluateCombo(f, spec, aisleMm, wallMm, free!.rowCase, free!.slotCase, true) : free!
    return { ...sel(rc0, best), best, selectionByColumns: true, alignMode: 'off', aisleUsedMm: aisleMm }
  }

  const al = alignedRows(f, spec, aisleMm, wallMm)
  let aligned: ComboEval | null = null
  if (al) {
    for (const s of sc0) {
      const e = evaluateCombo(f, spec, aisleMm, wallMm, al.rowCase, s, false, al.seq)
      if (!aligned || e.net > aligned.net) aligned = e
    }
  }
  const rcAll: LayoutCase<RowCaseId>[] = al ? [...rc0, al.rowCase] : rc0

  // 동점이면 통로폭을 바꾸지 않는 일반 배치를 우선
  if (clear && (!aligned || clear.net >= aligned.net)) {
    const best = detail ? evaluateCombo(f, spec, aisleMm, wallMm, clear.rowCase, clear.slotCase, true) : clear
    return { ...sel(rcAll, best), best, selectionByColumns: true, alignMode: 'clear', aisleUsedMm: aisleMm }
  }
  if (aligned && al) {
    const best = detail ? evaluateCombo(f, spec, aisleMm, wallMm, al.rowCase, aligned.slotCase, true, al.seq) : aligned
    return { ...sel(rcAll, best), best, selectionByColumns: true, alignMode: 'aligned', aisleUsedMm: al.aisleMm }
  }
  const best = detail ? evaluateCombo(f, spec, aisleMm, wallMm, free!.rowCase, free!.slotCase, true) : free!
  return { ...sel(rc0, best), best, selectionByColumns: true, alignMode: 'failed', aisleUsedMm: aisleMm }
}
