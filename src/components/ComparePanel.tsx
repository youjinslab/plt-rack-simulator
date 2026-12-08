import { useMemo, useState } from 'react'
import type { Scenario } from '../engine/types'
import { compareRows, evaluateSide, type Side } from '../io/compare'
import { listSaved, loadSaved } from '../io/storage'
import { FloorPlan2D } from './FloorPlan2D'

const CURRENT = '__current__'

/** A안 vs B안 비교 — A·B 각각 "지금 설정" 또는 이 브라우저에 저장된 설정 */
export function ComparePanel({ current }: { current: Scenario }) {
  const saved = listSaved(localStorage)
  const [a, setA] = useState(saved[0]?.name ?? CURRENT)
  const [b, setB] = useState(CURRENT)

  const pick = (key: string, label: string): Side => {
    if (key === CURRENT) return evaluateSide(label, current)
    try {
      return evaluateSide(label, loadSaved(localStorage, key).scenario)
    } catch (e) {
      return { label, s: current, r: null, issues: [], error: (e as Error).message }
    }
  }
  // 저장된 안은 고정, "지금 설정" 일 때만 현재 설정 변경을 따라간다
  const A = useMemo(() => pick(a, 'A'), [a, a === CURRENT ? current : null])
  const B = useMemo(() => pick(b, 'B'), [b, b === CURRENT ? current : null])
  const rows = useMemo(() => compareRows(A, B), [A, B])
  const extent =
    A.r && B.r
      ? { w: Math.max(A.r.geometry.building.w, B.r.geometry.building.w), l: Math.max(A.r.geometry.building.l, B.r.geometry.building.l) }
      : undefined

  const select = (value: string, onChange: (v: string) => void) => (
    <select value={value} onChange={(e) => onChange(e.target.value)}>
      <option value={CURRENT}>지금 설정 ({current.name})</option>
      {saved.map((x) => (
        <option key={x.name} value={x.name}>
          저장: {x.name}
        </option>
      ))}
    </select>
  )

  return (
    <div className="compare">
      <div className="cmp-head">
        <div>
          <b className="tag a">A안</b>
          {select(a, setA)}
        </div>
        <div>
          <b className="tag b">B안</b>
          {select(b, setB)}
        </div>
        {saved.length === 0 && <span className="muted">💾 저장으로 한 안을 보관한 뒤 설정을 바꾸면 두 안을 비교할 수 있습니다.</span>}
      </div>

      <table className="cmp-table">
        <thead>
          <tr>
            <th>항목</th>
            <th>A안</th>
            <th>B안</th>
            <th>B − A</th>
          </tr>
        </thead>
        <tbody>
          {rows.map((r, i) => (
            <tr key={r.label} className={(r.group === '조건' && r.changed ? 'chg ' : '') + (i > 0 && rows[i - 1].group !== r.group ? 'grp' : '')}>
              <th>
                {r.group === '조건' && <span className="muted">조건 · </span>}
                {r.label}
              </th>
              <td>{r.a}</td>
              <td>{r.b}</td>
              <td className={r.trend === 'better' ? 'up' : r.trend === 'worse' ? 'dn' : ''}>{r.diff ?? (r.group === '조건' && r.changed ? '다름' : '')}</td>
            </tr>
          ))}
        </tbody>
      </table>
      <p className="muted">노란 줄 = A·B 가 다른 조건. 초록 = B 가 유리, 빨강 = B 가 불리 (면적·차감·통로폭은 작을수록 유리).</p>

      <div className="cmp-plans">
        {[A, B].map((side) => (
          <div key={side.label} className="cmp-plan">
            <div className="cmp-plan-head">
              <b className={'tag ' + (side.label === 'A' ? 'a' : 'b')}>{side.label}안</b>
              {side.r ? `${side.r.total.toLocaleString('ko-KR')} PLT` : ''}
              {side.reverse?.status === 'ok' && ` · 필요 면적 ${side.reverse.areaPyeong.toLocaleString('ko-KR')}평`}
            </div>
            {side.r ? <FloorPlan2D r={side.r} extent={extent} /> : <div className="banner error">{side.error}</div>}
            {side.issues.filter((i) => i.level === 'warning').map((w) => (
              <div key={w.message} className="cmp-warn">
                ⚠ {w.message}
              </div>
            ))}
          </div>
        ))}
      </div>
    </div>
  )
}
