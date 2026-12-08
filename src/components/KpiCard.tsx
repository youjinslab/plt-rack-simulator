import type { ReverseResult } from '../engine/reverse'
import type { Result } from '../engine/types'
import { dec, int, m1 } from './format'

/** 오른쪽 위 핵심 숫자 카드 */
export function KpiCard({ r, reverse, target }: { r: Result; reverse?: ReverseResult; target: number }) {
  const aisle = r.blockedByAislePerLevel
    ? r.aisleBlockDeducted
      ? `통로 기둥 −${int(r.blockedByAislePerLevel)}`
      : `통로 영향 ${int(r.blockedByAislePerLevel)}(미차감)`
    : null
  const notes = [
    r.removedByColumnsPerLevel ? `기둥 −${int(r.removedByColumnsPerLevel)}/단` : null,
    aisle,
    r.endAisleMm > 0 ? '끝 통로' : null,
    r.runs > 1 ? `교행 ${r.crossAisleCount}개` : null,
    r.alignMode === 'aligned' ? `기둥 맞춤 통로 ${int(r.aisleUsedMm)}` : r.alignMode === 'clear' ? '통로 기둥 없음' : null,
  ].filter(Boolean)

  return (
    <div className="kpi float">
      {reverse ? (
        <>
          <div className="k">필요 면적 · 목표 {int(target)} PLT</div>
          <div className="big">
            {int(reverse.areaPyeong)}
            <span>평</span>
          </div>
          <div className="sub">
            {int(reverse.areaM2)}㎡ · {dec(reverse.buildingWm, 1)} × {dec(reverse.buildingLm, 1)} m{reverse.exact ? '' : ' · 근사값'}
          </div>
          <div className="kpi-line">
            그 면적에 <b>{int(r.total)} PLT</b> ({r.rows}줄 × {r.slots}자리 × {r.levels}단)
          </div>
        </>
      ) : (
        <>
          <div className="k">총 보관 가능</div>
          <div className="big">
            {int(r.total)}
            <span>PLT</span>
          </div>
          <div className="sub">
            {r.rows}줄 × {r.slots}자리 × {r.levels}단
          </div>
        </>
      )}
      <div className="kpi-grid">
        <div>
          <span>평당</span>
          <b>{dec(r.perPyeong, 1)}</b>
        </div>
        <div>
          <span>1단 PLT</span>
          <b>{int(r.netPerLevel)}</b>
        </div>
        <div>
          <span>면적</span>
          <b>{int(r.areaPyeong)}평</b>
        </div>
        <div>
          <span>단 높이</span>
          <b>{int(r.levelPitchMm)}</b>
        </div>
      </div>
      <div className="kpi-foot">
        창고 {dec(r.buildingWm, 1)} × {dec(r.buildingLm, 1)} m · 랙 구역 {m1(r.rackZoneWmm)} × {m1(r.rackZoneLmm)} m
        {notes.length > 0 && <div className="kpi-notes">{notes.join(' · ')}</div>}
      </div>
    </div>
  )
}
