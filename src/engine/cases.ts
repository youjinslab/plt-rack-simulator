import type { LayoutCase, RowCaseId, Segment, SlotCaseId } from './types'
import { intFloor } from './util'

/** 원본 가드: 고정 길이나 반복 피치가 구역보다 길면 그 경우는 0 */
function repeatOrNull(len: number, fixed: number, pitch: number): number | null {
  if (fixed > len || pitch > len) return null
  return intFloor((len - fixed) / pitch)
}

function selectMax<T extends LayoutCase<string>>(cases: T[]): T[] {
  let best = 0
  cases.forEach((c, i) => {
    if (c.total > cases[best].total) best = i
  })
  return cases.map((c, i) => ({ ...c, selected: i === best }))
}

const ROW_DEFS: { id: Exclude<RowCaseId, 'AL'>; label: string; extra: number }[] = [
  { id: 'II', label: '독립-독립', extra: 2 },
  { id: 'CI', label: '연결-독립', extra: 1 },
  { id: 'IC', label: '독립-연결', extra: 1 },
  { id: 'CC', label: '연결-연결', extra: 0 },
]

/**
 * 가로 방향 줄 수 (참고 계산표 4경우).
 * S 독립 랙 깊이, B 등맞대기 랙 깊이, A 통로, w 벽 여유. 반복 피치 = B + A.
 */
export function rowCases(W: number, S: number, B: number, A: number, w: number): LayoutCase<RowCaseId>[] {
  const pitch = B + A
  const fixed: Record<Exclude<RowCaseId, 'AL'>, number> = {
    II: w + S + A + S + w,
    CI: A + S + w,
    IC: w + S + A,
    CC: A,
  }
  return selectMax(
    ROW_DEFS.map(({ id, label, extra }) => {
      const n = repeatOrNull(W, fixed[id], pitch)
      return {
        caseId: id,
        label,
        fixedLengthMm: fixed[id],
        pitchMm: pitch,
        repeatCount: n ?? 0,
        connectedCount: n === null ? 0 : n * 2,
        independentCount: n === null ? 0 : extra,
        total: n === null ? 0 : n * 2 + extra,
        selected: false,
      }
    }),
  )
}

/** 가로 배열 순서. 길이 합 = 고정 길이 + n × (B + A) */
export function rowSequence(id: Exclude<RowCaseId, 'AL'>, n: number, S: number, B: number, A: number, w: number): Segment[] {
  const rep: Segment[] = []
  for (let i = 0; i < n; i++) rep.push({ kind: 'B', lengthMm: B }, { kind: 'A', lengthMm: A })
  const W_: Segment = { kind: 'wall', lengthMm: w }
  const S_: Segment = { kind: 'S', lengthMm: S }
  const A_: Segment = { kind: 'A', lengthMm: A }
  switch (id) {
    case 'II':
      return [W_, S_, A_, ...rep, S_, W_]
    case 'CI':
      return [A_, ...rep, S_, W_]
    case 'IC':
      return [W_, S_, A_, ...rep]
    case 'CC':
      return [A_, ...rep]
  }
}

const SLOT_DEFS: { id: SlotCaseId; label: string; extra: number }[] = [
  { id: 'CI', label: '연결-독립', extra: 1 },
  { id: 'CC', label: '연결-연결', extra: 0 },
]

/** 세로 방향 자리 수 (참고 계산표 2경우). I 독립 칸폭, C 연결 칸폭(k자리, 원본은 2), w 벽 여유. 반복 피치 = C. */
export function slotCases(L: number, I: number, C: number, w: number, k = 2): LayoutCase<SlotCaseId>[] {
  const fixed: Record<SlotCaseId, number> = { CI: w + I + w, CC: w + w }
  return selectMax(
    SLOT_DEFS.map(({ id, label, extra }) => {
      const n = repeatOrNull(L, fixed[id], C)
      return {
        caseId: id,
        label,
        fixedLengthMm: fixed[id],
        pitchMm: C,
        repeatCount: n ?? 0,
        connectedCount: n === null ? 0 : n * k,
        independentCount: n === null ? 0 : extra,
        total: n === null ? 0 : n * k + extra,
        selected: false,
      }
    }),
  )
}

/** 세로 배열 순서. 길이 합 = 고정 길이 + n × C */
export function slotSequence(id: SlotCaseId, n: number, I: number, C: number, w: number): Segment[] {
  const rep: Segment[] = []
  for (let i = 0; i < n; i++) rep.push({ kind: 'C', lengthMm: C })
  const W_: Segment = { kind: 'wall', lengthMm: w }
  return id === 'CI' ? [W_, { kind: 'I', lengthMm: I }, ...rep, W_] : [W_, ...rep, W_]
}
