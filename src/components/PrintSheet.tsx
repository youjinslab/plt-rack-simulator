import { loadHeightOf, type Issue, type Result, type Scenario } from '../engine/types'
import { CALC_VERSION } from '../engine/version'
import { DISCLAIMER, SOURCE } from '../engine/notice'
import { FloorPlan2D } from './FloorPlan2D'
import { dec, int, m1 } from './format'

/** 인쇄(PDF) 전용 A4 가로 1장. 화면에서는 숨기고 인쇄할 때만 보인다 — 탭과 상관없이 항상 그려 둔다. */
export function PrintSheet({ r, s, issues }: { r: Result; s: Scenario; issues: Issue[] }) {
  const wh = s.warehouse
  const k = s.columns
  const c = s.clearance
  const rows: [string, string][] = [
    ['창고', `${dec(r.buildingWm, 1)} × ${dec(r.buildingLm, 1)} m · ${int(r.areaPyeong)}평 (${int(r.areaM2)}㎡) · 높이 ${int(wh.heightMm)}mm`],
    ['보관 : 평치', `${wh.storageShare} : ${wh.floorShare} · 랙 구역 ${m1(r.rackZoneWmm)} × ${m1(r.rackZoneLmm)} m`],
    ['파렛트', `${s.pallet.preset === 'custom' ? '직접' : s.pallet.preset} ${s.pallet.widthMm}×${s.pallet.depthMm} · 전체 높이 ${int(loadHeightOf(s.pallet))}mm (화물 ${int(s.pallet.cargoHeightMm)})`],
    ['랙', `칸 ${int(r.rackSpec.indBayMm)}/${int(r.rackSpec.conBayMm)} · 깊이 ${int(r.rackSpec.depthMm)} · 높이 ${int(s.rack.heightMm)} · 단 높이 ${int(r.levelPitchMm)}mm`],
    ['통로', `${int(r.aisleUsedMm)}mm${r.aisleUsedMm !== c.aisleMm ? ` (설정 ${int(c.aisleMm)} → 기둥 맞춤)` : ''}${c.endAisleEnabled ? ` · 벽쪽 끝 통로 ${int(c.endAisleMm)}` : ''}${c.crossAisleEnabled ? ` · 교행 ${r.crossAisleCount}개` : ''}`],
    ['기둥', k.enabled ? `${int(k.spanXMm)} × ${int(k.spanZMm)} 간격 · ${int(k.sizeXMm)}×${int(k.sizeZMm)} · ${r.columnCount}개` : '없음'],
    ['랙 방향', s.goal.orientation === 'alongL' ? '창고 세로(L)와 나란히' : '창고 가로(W)와 나란히'],
  ]
  return (
    <section className="print-sheet" aria-hidden="true">
      <header>
        <h1>PLT Rack Simulator — {s.name}</h1>
        <span>{new Date().toLocaleString('ko-KR')} · 계산 엔진 {CALC_VERSION}</span>
      </header>
      <div className="ps-kpis">
        <div>
          <b>{int(r.total)}</b> PLT<small>{r.rows}줄 × {r.slots}자리 × {r.levels}단</small>
        </div>
        <div>
          <b>{dec(r.perPyeong, 1)}</b> PLT/평<small>면적 {int(r.areaPyeong)}평</small>
        </div>
        <div>
          <b>{int(r.netPerLevel)}</b> 1단 PLT<small>차감 전 {int(r.grossPerLevel)} · 기둥 −{int(r.removedByColumnsPerLevel)} · 통로 {r.aisleBlockDeducted ? '−' : ''}{int(r.blockedByAislePerLevel)}</small>
        </div>
      </div>
      <div className="ps-body">
        <div className="ps-plan">
          <FloorPlan2D r={r} />
        </div>
        <div className="ps-side">
          <table>
            <tbody>
              {rows.map(([a, b]) => (
                <tr key={a}>
                  <th>{a}</th>
                  <td>{b}</td>
                </tr>
              ))}
            </tbody>
          </table>
          {issues.length > 0 && (
            <ul className="ps-warn">
              {issues.map((i) => (
                <li key={i.code + i.message}>
                  ⚠ {i.message}
                  {i.fix && ` — ${i.fix}`}
                </li>
              ))}
            </ul>
          )}
        </div>
      </div>
      <footer>
        <p>{DISCLAIMER}</p>
        <p>{SOURCE} · MIT License</p>
      </footer>
    </section>
  )
}
