import { computeArea, type AreaResult } from './area'
import { buildGeometry, countColumns } from './geometry'
import { chooseLayout, makeFrame, type Frame, type LayoutChoice } from './layout'
import { computeLevels, type LevelsResult } from './levels'
import { deriveRackSpec } from './rackSpec'
import { validate } from './validate'
import { CALC_VERSION } from './version'
import type { CalcOutput, Issue, RackSpec, Scenario } from './types'

export type * from './types'

export interface Core {
  area: AreaResult
  spec: RackSpec
  lv: LevelsResult
  levels: number
  frame: Frame
  choice: LayoutChoice
  total: number
}

/** 수량만 계산 (도형 없음). 검증을 통과한 설정에만 쓴다 — 역산이 반복 호출한다. */
export function computeCore(s: Scenario, detail = false): Core {
  const { warehouse: wh, pallet, rack, clearance: cl, goal } = s
  const area = computeArea(wh)
  const spec = deriveRackSpec(pallet, rack, cl)
  const lv = computeLevels(wh, pallet, rack, cl)
  const levels = goal.levelsMode === 'manual' ? goal.levelsManual : lv.levels
  const frame = makeFrame(goal.orientation, area.buildingWm * 1000, area.buildingLm * 1000, area.rackZoneWmm, area.rackZoneLmm, s.columns, cl)
  const choice = chooseLayout(frame, spec, cl.aisleMm, cl.wallToRackMm, detail)
  return { area, spec, lv, levels, frame, choice, total: choice.best.net * levels }
}

/** 설정 → 결과. 반올림하지 않은 원시값을 돌려준다(반올림은 화면 표시에서만). */
export function calculate(s: Scenario): CalcOutput {
  const issues: Issue[] = validate(s)
  if (issues.some((i) => i.level === 'error')) return { ok: false, issues }

  const core = computeCore(s, true)
  const { area, spec, lv, levels, frame, choice } = core
  const best = choice.best
  const geometry = buildGeometry({
    frame,
    combo: best,
    spec,
    columns: s.columns,
    floorAreaM2: area.floorAreaM2,
    palletWidthMm: s.pallet.widthMm,
    palletDepthMm: s.pallet.depthMm,
  })

  const deducted = !!frame.grid?.deduct
  const cl0 = s.clearance
  if (best.gross === 0)
    issues.push({ code: 'NO_FIT', level: 'warning', field: 'warehouse.areaValue', message: '랙 구역이 작아 랙을 한 줄도 놓을 수 없습니다', fix: '면적이나 보관 비율을 늘리거나 통로 폭을 줄여 보세요' })
  if (levels === 0)
    issues.push({ code: 'NO_FIT', level: 'warning', field: 'warehouse.heightMm', message: '높이 조건상 파렛트를 한 단도 쌓을 수 없습니다', fix: '창고 높이를 높이거나 화물 높이·천장 여유를 줄여 보세요' })
  if (!cl0.crossAisleEnabled && best.gross > 0 && frame.runLen > cl0.maxRunMm)
    issues.push({
      code: 'LONG_RUN',
      level: 'warning',
      field: 'clearance.crossAisleEnabled',
      message: `랙 줄 길이 ${(frame.runLen / 1000).toFixed(1)}m — 교행 통로 없음`,
      fix: `${(cl0.maxRunMm / 1000).toLocaleString()}m가 넘으면 지게차가 반대편 통로로 건너가려면 줄 끝까지 돌아가야 합니다. 교행 통로를 켜 보세요`,
    })
  if (best.aisleColumnHits > 0)
    issues.push({
      code: 'AISLE_COLUMN',
      level: 'warning',
      field: 'columns.spanXMm',
      fix: '기둥 간격·통로 폭을 확인하거나 랙을 90° 돌려 보세요',
      message: `통로에 기둥 ${best.aisleColumnHits}개 — 남는 통로폭 최소 ${Math.round(best.minAisleClearMm).toLocaleString()}mm. ${
        deducted ? '기둥 앞뒤 칸을 접근 제한으로 차감했습니다' : '접근 제한 칸은 수량에서 빼지 않았습니다(경고만)'
      }`,
    })
  if (choice.alignMode === 'failed')
    issues.push({
      code: 'AISLE_COLUMN',
      level: 'warning',
      field: 'columns.spanXMm',
      fix: '기둥 간격을 넓히거나 통로 폭을 줄여 보세요',
      message: `통로에 기둥이 없는 배치를 만들 수 없어(기둥 간격이 등맞대기 랙 + 통로 ${Math.round(spec.b2bDepthMm + cl0.aisleMm).toLocaleString()}mm 보다 좁음) 일반 배치로 계산했습니다`,
    })
  if (choice.alignMode === 'aligned' && choice.aisleUsedMm > cl0.aisleMm * 1.5)
    issues.push({
      code: 'AISLE_COLUMN',
      level: 'warning',
      field: 'columns.spanXMm',
      message: `기둥 간격에 맞추느라 통로폭이 ${Math.round(choice.aisleUsedMm).toLocaleString()}mm 로 넓어졌습니다 (설정 ${Math.round(cl0.aisleMm).toLocaleString()}mm). 기둥 간격을 확인하거나 맞춤 배치를 꺼 보세요`,
    })
  if (best.crossColumnHits > 0)
    issues.push({ code: 'AISLE_COLUMN', level: 'warning', field: 'columns.spanZMm', message: `교행 통로에 기둥 ${best.crossColumnHits}개 — 교행 폭이 줄어듭니다(수량 영향 없음)` })

  return {
    ok: true,
    issues,
    result: {
      calcVersion: CALC_VERSION,
      ...area,
      rackSpec: spec,
      rowCases: choice.rc,
      slotCases: choice.sc,
      rows: best.rowsX.length,
      slots: best.slotsAlongZ,
      runs: frame.runs,
      runLengthMm: frame.runLen,
      crossAisleCount: frame.runs - 1,
      endAisleMm: frame.zStart,
      selectionByColumns: choice.selectionByColumns,
      columnCount: geometry.columns.length,
      aisleColumnHits: best.aisleColumnHits,
      crossColumnHits: best.crossColumnHits,
      minAisleClearMm: best.minAisleClearMm,
      aisleBlockDeducted: deducted,
      alignMode: choice.alignMode,
      aisleUsedMm: choice.aisleUsedMm,
      levels,
      levelsByHeight: lv.byHeight,
      levelsByRack: lv.byRack,
      levelPitchMm: lv.pitchMm,
      grossPerLevel: best.gross,
      removedByColumnsPerLevel: best.removed,
      blockedByAislePerLevel: best.blocked,
      netPerLevel: best.net,
      total: core.total,
      perPyeong: core.total / area.areaPyeong,
      orientation: s.goal.orientation,
      geometry,
    },
  }
}

export { countColumns }
