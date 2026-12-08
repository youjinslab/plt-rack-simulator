// 입력·결과 타입. 길이는 mm, 창고 가로·세로 직접 입력만 m. 비율(데드·평치)은 0~1 소수.

export type AreaUnit = 'pyeong' | 'm2'
export type SizeMode = 'area' | 'dims'
export type Orientation = 'alongL' | 'alongW'
export type AislePreset = 'counterbalance' | 'reach' | 'vna' | 'custom'
export type PlanMode = 'auto' | 'manual'
export type PalletPreset = 'T11' | 'T12' | 'EUR' | 'custom'

export interface Warehouse {
  sizeMode: SizeMode
  areaValue: number
  areaUnit: AreaUnit
  ratioW: number
  ratioL: number
  widthM: number
  lengthM: number
  heightMm: number
  ceilingClearMm: number
  /** 보관(랙) : 평치(입출고 대기 등) 비율. 기본 7 : 3 */
  storageShare: number
  floorShare: number
}

export interface ColumnGrid {
  enabled: boolean
  spanXMm: number
  spanZMm: number
  sizeXMm: number
  sizeZMm: number
  offsetXMm: number
  offsetZMm: number
  rackGapMm: number
  aisleBlockMode: 'deduct' | 'warn'
  aisleBlockMarginMm: number
  /** 기둥 맞춤 배치: 기둥 줄이 등맞대기 랙 한가운데 오도록 통로폭을 자동 조절 (기본 켬) */
  alignToColumns: boolean
}

export interface Pallet {
  preset: PalletPreset
  widthMm: number
  depthMm: number
  /** 빈 파렛트 높이 */
  palletHeightMm: number
  /** 파렛트 위 화물 높이 (사용자 입력, 기본 1,500) */
  cargoHeightMm: number
}

/** 파렛트 + 화물 전체 높이 */
export const loadHeightOf = (p: Pallet) => p.palletHeightMm + p.cargoHeightMm

export interface RackSpecInput {
  heightMm: number
  beamHeightMm: number
  maxLevels: number
  planMode: PlanMode
  uprightMm: number
  sideGapMm: number
  overhangMm: number
  /** 연결형 칸 하나에 단마다 넣는 파렛트 수 (기본 2, 유로 PLT 3) */
  palletsPerBay: number
  manualIndBayMm: number
  manualConBayMm: number
  manualDepthMm: number
}

export interface Clearance {
  wallToRackMm: number
  backToBackMm: number
  aislePreset: AislePreset
  aisleMm: number
  loadToBeamMm: number
  /** 교행 통로: 랙 줄이 maxRunMm 보다 길면 줄을 끊고 가로지르는 통로를 넣는다 (신규 규칙, 기본 끔) */
  crossAisleEnabled: boolean
  crossAisleMm: number
  maxRunMm: number
  /** 벽쪽 끝 통로: 랙 줄이 벽에 닿는 끝(랙 구역 시작 쪽)에 줄을 가로지르는 통로 (신규, 기본 끔) */
  endAisleEnabled: boolean
  endAisleMm: number
}

export interface Goal {
  mode: 'areaToQty' | 'qtyToArea'
  targetPallets: number
  levelsMode: 'auto' | 'manual'
  levelsManual: number
  orientation: Orientation
}

export interface Scenario {
  schemaVersion: 1
  calcProfile: 'mulnona-v1'
  name: string
  warehouse: Warehouse
  columns: ColumnGrid
  pallet: Pallet
  rack: RackSpecInput
  clearance: Clearance
  goal: Goal
}

export type IssueCode =
  | 'RANGE'
  | 'CEILING'
  | 'LIMIT'
  | 'BAY_FIT'
  | 'LEVELS_EXCEED'
  | 'RACK_TOO_TALL'
  | 'NO_FIT'
  | 'AISLE_COLUMN'
  | 'BAY_GAP'
  | 'LONG_RUN'
  | 'LOAD_GAP'

export interface Issue {
  code: IssueCode
  level: 'error' | 'warning'
  field?: string
  message: string
  /** 고치는 방법 안내 (경고 팝업에 표시) */
  fix?: string
}

export interface RackSpec {
  indBayMm: number
  conBayMm: number
  depthMm: number
  b2bDepthMm: number
  uprightMm: number
  /** 연결형 칸당 파렛트 수 */
  perConBay: number
}

export type RowCaseId = 'II' | 'CI' | 'IC' | 'CC' | 'AL'
export type SlotCaseId = 'CI' | 'CC'

export interface LayoutCase<Id extends string> {
  caseId: Id
  label: string
  fixedLengthMm: number
  pitchMm: number
  repeatCount: number
  connectedCount: number
  independentCount: number
  total: number
  selected: boolean
}

/** 배열 순서의 한 토막. 가로: wall·S(독립 랙)·A(통로)·B(등맞대기 랙). 세로: wall·I(독립 칸)·C(연결 칸) */
export interface Segment {
  kind: 'wall' | 'S' | 'A' | 'B' | 'I' | 'C'
  lengthMm: number
}

export interface Rect {
  x0: number
  x1: number
  z0: number
  z1: number
}

export interface Geometry {
  /** 창고 좌표계(mm). x = 창고 가로 W, z = 창고 세로 L */
  building: { w: number; l: number }
  rackZone: Rect
  zones: (Rect & { kind: 'floor' })[]
  aisles: Rect[]
  crossAisles: Rect[]
  /** 창고 안쪽 기둥 (실제 두께) */
  columns: Rect[]
  /** 기둥에 걸려 빠진 칸 */
  removedBays: Rect[]
  /** 통로 기둥으로 접근 제한된 칸 (차감 모드에서만 수량에서 빠짐) */
  blockedBays: Rect[]
  /** 랙 줄(파렛트 깊이 1개 단위) × 교행 구간 — 랙 구조물 범위 */
  rows: Rect[]
  /** 칸(베이) — 랙 구조물 범위 */
  bays: (Rect & { kind: 'I' | 'C' })[]
  /** 수량에 들어간 파렛트 자리 — 1단 기준, 파렛트 외곽(돌출 포함) */
  slots: Rect[]
}

export interface Result {
  calcVersion: string
  areaM2: number
  areaPyeong: number
  buildingWm: number
  buildingLm: number
  floorAreaM2: number
  rackAreaM2: number
  rackZoneWmm: number
  rackZoneLmm: number
  rackSpec: RackSpec
  rowCases: LayoutCase<RowCaseId>[]
  slotCases: LayoutCase<SlotCaseId>[]
  rows: number
  /** 줄 방향 자리 수 (교행 구간 합) */
  slots: number
  /** 교행 통로로 나뉜 구간 수, 구간 길이, 교행 통로 수 */
  runs: number
  runLengthMm: number
  crossAisleCount: number
  /** 벽쪽 끝 통로 폭 (없으면 0) */
  endAisleMm: number
  /** 기둥 반영 후 수량으로 배치를 다시 골랐는지 */
  selectionByColumns: boolean
  columnCount: number
  aisleColumnHits: number
  crossColumnHits: number
  minAisleClearMm: number
  aisleBlockDeducted: boolean
  /**
   * 기둥 맞춤 규칙 결과: off(기둥 없음·규칙 끔) / aligned(통로폭 자동 맞춤 배치 채택)
   * / clear(일반 배치인데 통로에 기둥이 없어 그대로 채택) / failed(통로 기둥 없는 배치를 못 만듦 → 일반 배치)
   */
  alignMode: 'off' | 'aligned' | 'clear' | 'failed'
  /** 실제 적용된 통로폭 (맞춤 배치면 자동 조절된 값) */
  aisleUsedMm: number
  levels: number
  levelsByHeight: number
  levelsByRack: number
  levelPitchMm: number
  grossPerLevel: number
  removedByColumnsPerLevel: number
  blockedByAislePerLevel: number
  netPerLevel: number
  total: number
  perPyeong: number
  orientation: Orientation
  geometry: Geometry
}

export type CalcOutput =
  | { ok: true; result: Result; issues: Issue[] }
  | { ok: false; issues: Issue[] }
