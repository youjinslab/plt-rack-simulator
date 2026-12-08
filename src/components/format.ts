/** 화면 표시용 반올림 — 엔진 값은 원시값 그대로 두고 여기서만 자른다 */
export const int = (n: number) => (Number.isFinite(n) ? Math.round(n).toLocaleString('ko-KR') : '—')
export const dec = (n: number, d = 1) =>
  Number.isFinite(n) ? n.toLocaleString('ko-KR', { minimumFractionDigits: d, maximumFractionDigits: d }) : '—'
export const m1 = (mm: number) => dec(mm / 1000, 1)
