import type { LayoutCase, Result } from '../engine/types'
import { dec, int } from './format'

function CaseRows<T extends string>({ title, cases, unit }: { title: string; cases: LayoutCase<T>[]; unit: string }) {
  return (
    <>
      {cases.map((c, i) => (
        <tr key={c.caseId} className={c.selected ? 'sel' : ''}>
          {i === 0 && <td rowSpan={cases.length}>{title}</td>}
          <td>{c.label}</td>
          <td className="num">{int(c.fixedLengthMm)}</td>
          <td className="num">{int(c.pitchMm)}</td>
          <td className="num">{c.repeatCount}</td>
          <td className="num">{c.connectedCount}</td>
          <td className="num">{c.independentCount}</td>
          <td className="num">
            <b>{c.total}</b> {unit}
            {c.selected && ' ✔'}
          </td>
        </tr>
      ))}
    </>
  )
}

export function BasisTable({ r }: { r: Result }) {
  return (
    <div className="basis">
      <div className="basis-grid">
        <table>
          <thead>
            <tr>
              <th colSpan={2}>면적 환산</th>
            </tr>
          </thead>
          <tbody>
            <tr><td>전체 면적</td><td className="num">{int(r.areaPyeong)}평 · {dec(r.areaM2, 0)}㎡</td></tr>
            <tr><td>창고 가로 × 세로</td><td className="num">{dec(r.buildingWm, 1)} × {dec(r.buildingLm, 1)} m</td></tr>
            <tr><td>평치 면적</td><td className="num">{dec(r.floorAreaM2, 0)}㎡</td></tr>
            <tr><td>랙 구역 면적</td><td className="num">{dec(r.rackAreaM2, 0)}㎡</td></tr>
            {r.endAisleMm > 0 && <tr><td>벽쪽 끝 통로</td><td className="num">{int(r.endAisleMm)} mm (줄 길이에서 뺌)</td></tr>}
            {r.runs > 1 && <tr><td>교행 구간 길이 × 구간 수</td><td className="num">{int(r.runLengthMm)} mm × {r.runs}</td></tr>}
            <tr><td>랙 구역 가로 × 세로</td><td className="num">{int(r.rackZoneWmm)} × {int(r.rackZoneLmm)} mm</td></tr>
          </tbody>
        </table>
        <table>
          <thead>
            <tr>
              <th>방향</th>
              <th>경우</th>
              <th>고정 길이 D</th>
              <th>반복 피치</th>
              <th>반복 n</th>
              <th>연결형</th>
              <th>독립형</th>
              <th>합계</th>
            </tr>
          </thead>
          <tbody>
            <CaseRows title="줄 (통로 가로지름)" cases={r.rowCases} unit="줄" />
            <CaseRows title="자리 (줄 방향)" cases={r.slotCases} unit="자리" />
          </tbody>
        </table>
      </div>
      <p className="muted">
        개수 = 반복 n × 2(줄) 또는 반복 n × 연결형 칸당 {r.rackSpec.perConBay}개(자리) + 끝 랙 개수. 고정 길이나 반복 피치가 구역보다 길면 0.{' '}
        {r.selectionByColumns
          ? '기둥이 있어 가로 4 × 세로 2 조합을 기둥 반영 후 수량으로 비교해 가장 많은 조합(✔)을 골랐습니다.'
          : '각 방향에서 가장 큰 경우(✔)를 씁니다.'}
        {r.alignMode === 'aligned' &&
          ` 통로에 기둥이 없는 배치 중 가장 많은 것: 기둥 맞춤 배치(기둥 간격 안에 등맞대기 랙 + 통로 묶음, 통로폭 ${int(r.aisleUsedMm)}mm 로 자동 조절).`}
        {r.alignMode === 'clear' && ' 통로에 기둥이 없는 배치 중 가장 많은 것: 일반 배치가 이미 통로에 기둥이 없어 통로폭을 그대로 썼습니다.'}
        {r.runs > 1 &&
          ` 교행 통로로 줄을 ${r.runs}구간(구간 길이 ${int(r.runLengthMm)}mm)으로 나눠, 자리 수는 구간 하나 기준이며 전체는 × ${r.runs} 입니다.`}
      </p>
    </div>
  )
}
