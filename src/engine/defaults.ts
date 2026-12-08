import type { AislePreset, PalletPreset, Scenario } from './types'

/** 지게차 종류별 통로폭 참고값(mm). 실제 값은 장비 사양으로 확인해야 한다. */
export const AISLE_PRESETS: Record<Exclude<AislePreset, 'custom'>, { label: string; aisleMm: number }> = {
  counterbalance: { label: '카운터밸런스', aisleMm: 3300 },
  reach: { label: '리치트럭', aisleMm: 2800 },
  vna: { label: 'VNA', aisleMm: 1800 },
}

/** 파렛트 규격 버튼. T11·T12 = KS 일관수송용 표준(국내 사용량 절반가량), 유로는 짧은 변이 랙 앞면 */
export const PALLET_PRESETS: Record<Exclude<PalletPreset, 'custom'>, { label: string; widthMm: number; depthMm: number; palletHeightMm: number; perBay: number }> = {
  T11: { label: 'T11', widthMm: 1100, depthMm: 1100, palletHeightMm: 150, perBay: 2 },
  T12: { label: 'T12', widthMm: 1200, depthMm: 1000, palletHeightMm: 150, perBay: 2 },
  EUR: { label: '유로', widthMm: 800, depthMm: 1200, palletHeightMm: 144, perBay: 3 },
}

/** 기본 설정값 — 참고 계산표의 기본 조건과 같은 결과(16 × 74 × 4단 = 4,736 PLT)가 나오도록 맞춤 */
export function defaultScenario(): Scenario {
  return {
    schemaVersion: 1,
    calcProfile: 'mulnona-v1',
    name: '기본 설정',
    warehouse: {
      sizeMode: 'area',
      areaValue: 2000,
      areaUnit: 'pyeong',
      ratioW: 1,
      ratioL: 2,
      widthM: 57.5,
      lengthM: 115,
      heightMm: 9000,
      ceilingClearMm: 1000,
      storageShare: 7,
      floorShare: 3,
    },
    columns: {
      enabled: false,
      spanXMm: 11000,
      spanZMm: 11000,
      sizeXMm: 600,
      sizeZMm: 600,
      offsetXMm: 0,
      offsetZMm: 0,
      rackGapMm: 100,
      aisleBlockMode: 'deduct',
      aisleBlockMarginMm: 1500,
      alignToColumns: true,
    },
    pallet: { preset: 'T11', widthMm: 1100, depthMm: 1100, palletHeightMm: 150, cargoHeightMm: 1500 },
    rack: {
      heightMm: 7000,
      beamHeightMm: 150,
      maxLevels: 4,
      planMode: 'auto',
      uprightMm: 85,
      sideGapMm: 100,
      overhangMm: 50,
      palletsPerBay: 2,
      manualIndBayMm: 1385,
      manualConBayMm: 2585,
      manualDepthMm: 1000,
    },
    clearance: {
      wallToRackMm: 150,
      backToBackMm: 200,
      aislePreset: 'counterbalance',
      aisleMm: 3300,
      loadToBeamMm: 200,
      crossAisleEnabled: false,
      crossAisleMm: 3300,
      maxRunMm: 40000,
      endAisleEnabled: false,
      endAisleMm: 3300,
    },
    goal: { mode: 'areaToQty', targetPallets: 8000, levelsMode: 'auto', levelsManual: 4, orientation: 'alongL' },
  }
}
