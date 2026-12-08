import { computeArea } from './area'
import { countColumns } from './geometry'
import { computeLevels } from './levels'
import { deriveRackSpec } from './rackSpec'
import type { Issue, Scenario } from './types'

export const LIMITS = { maxPyeong: 100_000, maxTargetPallets: 1_000_000, maxColumns: 20_000, maxPalletsPerBay: 4 }

/** 참고값: 칸 안 파렛트 사이·파렛트와 업라이트 사이 권장 최소 간격, 적재물 위 권장 최소 여유 (mm) */
export const RECOMMENDED = { bayGapMm: 75, loadToBeamMm: 100 }

/** 칸 안 실제 간격: (칸 폭 − 업라이트 − 개수 × 파렛트 가로) ÷ (개수 + 1) */
export const bayGapOf = (bayMm: number, uprightMm: number, n: number, palletW: number) => (bayMm - uprightMm - n * palletW) / (n + 1)

/** 권장 간격을 지키는 최소 칸 폭 */
export const bayNeedOf = (uprightMm: number, n: number, palletW: number, gap = RECOMMENDED.bayGapMm) => n * palletW + (n + 1) * gap + uprightMm

type Rule = [field: string, value: number, kind: 'pos' | 'nonneg' | 'int1' | 'ratio']

/** 입력 검증. 화면·링크·브라우저 저장 어디서 온 값이든 계산 전에 반드시 거친다. */
export function validate(s: Scenario): Issue[] {
  const { warehouse: wh, pallet: p, rack: r, clearance: c, goal: g } = s
  const rules: Rule[] = [
    ['warehouse.heightMm', wh.heightMm, 'pos'],
    ['warehouse.ceilingClearMm', wh.ceilingClearMm, 'nonneg'],
    ['warehouse.storageShare', wh.storageShare, 'pos'],
    ['warehouse.floorShare', wh.floorShare, 'nonneg'],
    ['pallet.widthMm', p.widthMm, 'pos'],
    ['pallet.depthMm', p.depthMm, 'pos'],
    ['pallet.palletHeightMm', p.palletHeightMm, 'nonneg'],
    ['pallet.cargoHeightMm', p.cargoHeightMm, 'pos'],
    ['rack.heightMm', r.heightMm, 'pos'],
    ['rack.beamHeightMm', r.beamHeightMm, 'nonneg'],
    ['rack.maxLevels', r.maxLevels, 'int1'],
    ['rack.uprightMm', r.uprightMm, 'nonneg'],
    ['rack.sideGapMm', r.sideGapMm, 'nonneg'],
    ['rack.overhangMm', r.overhangMm, 'nonneg'],
    ['rack.palletsPerBay', r.palletsPerBay, 'int1'],
    ['clearance.wallToRackMm', c.wallToRackMm, 'nonneg'],
    ['clearance.backToBackMm', c.backToBackMm, 'nonneg'],
    ['clearance.aisleMm', c.aisleMm, 'pos'],
    ['clearance.loadToBeamMm', c.loadToBeamMm, 'nonneg'],
  ]
  const forward = g.mode === 'areaToQty'
  if (wh.sizeMode === 'area') {
    if (forward) rules.push(['warehouse.areaValue', wh.areaValue, 'pos'])
    rules.push(['warehouse.ratioW', wh.ratioW, 'pos'], ['warehouse.ratioL', wh.ratioL, 'pos'])
  } else {
    rules.push(['warehouse.widthM', wh.widthM, 'pos'], ['warehouse.lengthM', wh.lengthM, 'pos'])
  }
  if (r.planMode === 'manual') {
    rules.push(['rack.manualIndBayMm', r.manualIndBayMm, 'pos'], ['rack.manualConBayMm', r.manualConBayMm, 'pos'], ['rack.manualDepthMm', r.manualDepthMm, 'pos'])
  }
  if (s.columns.enabled) {
    const k = s.columns
    rules.push(
      ['columns.spanXMm', k.spanXMm, 'pos'],
      ['columns.spanZMm', k.spanZMm, 'pos'],
      ['columns.sizeXMm', k.sizeXMm, 'pos'],
      ['columns.sizeZMm', k.sizeZMm, 'pos'],
      ['columns.offsetXMm', k.offsetXMm, 'nonneg'],
      ['columns.offsetZMm', k.offsetZMm, 'nonneg'],
      ['columns.rackGapMm', k.rackGapMm, 'nonneg'],
      ['columns.aisleBlockMarginMm', k.aisleBlockMarginMm, 'nonneg'],
    )
  }
  if (c.endAisleEnabled) rules.push(['clearance.endAisleMm', c.endAisleMm, 'pos'])
  if (c.crossAisleEnabled) rules.push(['clearance.crossAisleMm', c.crossAisleMm, 'pos'], ['clearance.maxRunMm', c.maxRunMm, 'pos'])
  if (g.levelsMode === 'manual') rules.push(['goal.levelsManual', g.levelsManual, 'int1'])
  if (g.mode === 'qtyToArea') rules.push(['goal.targetPallets', g.targetPallets, 'int1'])

  const issues: Issue[] = []
  for (const [field, v, kind] of rules) {
    const bad =
      !Number.isFinite(v) ||
      (kind === 'pos' && v <= 0) ||
      (kind === 'nonneg' && v < 0) ||
      (kind === 'int1' && (v < 1 || !Number.isInteger(v))) ||
      (kind === 'ratio' && (v < 0 || v >= 1))
    if (bad) {
      const msg =
        kind === 'int1' ? '1 이상의 정수를 넣어 주세요' : kind === 'ratio' ? '0~99% 사이로 넣어 주세요' : kind === 'pos' ? '0보다 큰 값을 넣어 주세요' : '0 이상의 값을 넣어 주세요'
      issues.push({ code: 'RANGE', level: 'error', field, message: msg })
    }
  }
  if (issues.length) return issues

  if (wh.ceilingClearMm >= wh.heightMm)
    issues.push({ code: 'CEILING', level: 'error', field: 'warehouse.ceilingClearMm', message: '천장 여유가 창고 높이보다 작아야 합니다' })
  const area = computeArea(wh)
  if (forward && area.areaPyeong > LIMITS.maxPyeong)
    issues.push({ code: 'LIMIT', level: 'error', field: wh.sizeMode === 'area' ? 'warehouse.areaValue' : 'warehouse.widthM', message: `면적은 ${LIMITS.maxPyeong.toLocaleString()}평 이하로 넣어 주세요` })
  if (g.mode === 'qtyToArea' && g.targetPallets > LIMITS.maxTargetPallets)
    issues.push({ code: 'LIMIT', level: 'error', field: 'goal.targetPallets', message: `목표는 ${LIMITS.maxTargetPallets.toLocaleString()} PLT 이하로 넣어 주세요` })

  if (forward && countColumns(s.columns, area.buildingWm * 1000, area.buildingLm * 1000) > LIMITS.maxColumns)
    issues.push({ code: 'LIMIT', level: 'error', field: 'columns.spanXMm', message: `기둥이 ${LIMITS.maxColumns.toLocaleString()}개를 넘습니다. 간격을 늘려 주세요` })
  if (r.palletsPerBay > LIMITS.maxPalletsPerBay)
    issues.push({ code: 'RANGE', level: 'error', field: 'rack.palletsPerBay', message: `칸당 파렛트는 ${LIMITS.maxPalletsPerBay}개 이하로 넣어 주세요` })
  if (c.crossAisleEnabled && c.maxRunMm <= c.crossAisleMm)
    issues.push({ code: 'RANGE', level: 'error', field: 'clearance.maxRunMm', message: '최대 연속 길이가 교행 통로 폭보다 커야 합니다' })

  const spec = deriveRackSpec(p, r, c)
  if (spec.depthMm <= 0)
    issues.push({ code: 'RANGE', level: 'error', field: 'rack.overhangMm', message: '파렛트 세로가 앞뒤 돌출의 2배보다 커야 합니다' })
  const n = r.palletsPerBay
  const indGap = bayGapOf(spec.indBayMm, r.uprightMm, 1, p.widthMm)
  const conGap = bayGapOf(spec.conBayMm, r.uprightMm, n, p.widthMm)
  const fewer = n > 1 ? ` 또는 칸당 ${n - 1}개로 줄이세요` : ''
  if (r.planMode === 'manual') {
    if (indGap < 0)
      issues.push({ code: 'BAY_FIT', level: 'error', field: 'rack.manualIndBayMm', message: '독립형 칸에 파렛트 1개가 들어가지 않습니다' })
    if (conGap < 0)
      issues.push({
        code: 'BAY_FIT',
        level: 'error',
        field: 'rack.manualConBayMm',
        message: `연결형 칸에 파렛트 ${n}개가 들어가지 않습니다 — 칸 폭을 ${mm(bayNeedOf(r.uprightMm, n, p.widthMm))}mm 이상으로 ${n > 1 ? `늘리거나 칸당 ${n - 1}개로 줄이세요` : '늘리세요'}`,
      })
  }
  if (issues.some((i) => i.level === 'error')) return issues

  const lv = computeLevels(wh, p, r, c)
  const limit = Math.min(lv.byHeight, lv.byRack)
  if (g.levelsMode === 'manual' && g.levelsManual > limit)
    issues.push({ code: 'LEVELS_EXCEED', level: 'error', field: 'goal.levelsManual', message: `높이·랙 조건상 최대 ${limit}단입니다` })
  if (r.heightMm > lv.effectiveHeightMm)
    issues.push({
      code: 'RACK_TOO_TALL',
      level: 'warning',
      field: 'rack.heightMm',
      message: '랙 높이가 (창고 높이 − 천장 여유)보다 높습니다',
      fix: `랙 높이를 ${mm(lv.effectiveHeightMm)}mm 이하로 낮추거나 창고 높이·천장 여유를 확인하세요`,
    })

  // 칸 안 간격 — 계산은 되지만 지게차로 넣고 빼기 빠듯한 경우
  const G = RECOMMENDED.bayGapMm
  if (r.planMode === 'auto') {
    if (r.sideGapMm < G)
      issues.push({
        code: 'BAY_GAP',
        level: 'warning',
        field: 'rack.sideGapMm',
        message: `칸 안 간격 ${mm(r.sideGapMm)}mm — 권장 ${G}mm 이상`,
        fix: `좌우 여유를 ${G}mm 이상으로 넣으세요 (연결형 칸 폭 ${mm(bayNeedOf(r.uprightMm, n, p.widthMm))}mm)${fewer.replace(' 또는', '. 또는')}`,
      })
  } else {
    if (conGap >= 0 && conGap < G)
      issues.push({
        code: 'BAY_GAP',
        level: 'warning',
        field: 'rack.manualConBayMm',
        message: `연결형 칸(${n}개) 안 간격 ${mm(conGap)}mm — 권장 ${G}mm 이상`,
        fix: `칸 폭을 ${mm(bayNeedOf(r.uprightMm, n, p.widthMm))}mm 이상으로 ${n > 1 ? `늘리거나 칸당 ${n - 1}개로 줄이세요` : '늘리세요'}`,
      })
    if (indGap >= 0 && indGap < G)
      issues.push({
        code: 'BAY_GAP',
        level: 'warning',
        field: 'rack.manualIndBayMm',
        message: `독립형 칸 안 간격 ${mm(indGap)}mm — 권장 ${G}mm 이상`,
        fix: `독립형 칸 폭을 ${mm(bayNeedOf(r.uprightMm, 1, p.widthMm))}mm 이상으로 늘리세요`,
      })
  }
  if (c.loadToBeamMm < RECOMMENDED.loadToBeamMm)
    issues.push({
      code: 'LOAD_GAP',
      level: 'warning',
      field: 'clearance.loadToBeamMm',
      message: `적재물 ~ 빔 여유 ${mm(c.loadToBeamMm)}mm — 권장 ${RECOMMENDED.loadToBeamMm}mm 이상`,
      fix: '지게차가 파렛트를 들어 올려 넣고 빼는 여유입니다. 늘리면 단수가 줄 수 있습니다',
    })
  return issues
}

const mm = (v: number) => Math.round(v).toLocaleString()
