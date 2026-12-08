import { convertAreaValue } from '../engine/area'
import { AISLE_PRESETS, PALLET_PRESETS } from '../engine/defaults'
import { deriveRackSpec } from '../engine/rackSpec'
import { bayGapOf } from '../engine/validate'
import { loadHeightOf, type AislePreset, type AreaUnit, type Orientation, type PalletPreset, type Result, type Scenario } from '../engine/types'
import { useScenario } from '../store/scenario'
import { Choice, NumField, Section } from './fields'

interface Props {
  errors: Record<string, string>
  lastResult: Result | null
  onCollapse: () => void
}

export function SettingsPanel({ errors, lastResult, onCollapse }: Props) {
  const s = useScenario((st) => st.scenario)
  const update = useScenario((st) => st.update)
  const reset = useScenario((st) => st.reset)
  const set = (fn: (d: Scenario) => void) => update(fn)
  const err = (k: string) => errors[k]
  const { warehouse: wh, pallet: p, rack: r, clearance: c, goal: g, columns: k } = s
  const spec = deriveRackSpec(p, r, c)

  return (
    <aside className="panel float">
      <div className="panel-head">
        <strong>설정</strong>
        <button type="button" className="link" onClick={reset}>
          기본값으로
        </button>
        <button type="button" className="icon-btn" onClick={onCollapse} title="설정 접기" aria-label="설정 접기">
          «
        </button>
      </div>

      {g.mode === 'qtyToArea' && (
        <div className="target">
          <NumField
            label="목표 보관 수량"
            value={g.targetPallets}
            unit="PLT"
            error={err('goal.targetPallets')}
            onChange={(v) => set((d) => void (d.goal.targetPallets = v))}
            tip="이만큼 담을 수 있는 최소 면적(평 단위)을 찾습니다. 가로:세로 비율은 아래 창고 값을 씁니다"
          />
        </div>
      )}

      <Section title="🏭 창고" summary={wh.sizeMode === 'area' ? (g.mode === 'qtyToArea' ? `비율 ${wh.ratioW}:${wh.ratioL}` : `${fmt(wh.areaValue)}${wh.areaUnit === 'pyeong' ? '평' : '㎡'} · ${wh.ratioW}:${wh.ratioL}`) : `${wh.widthM}×${wh.lengthM}m`}>
        <Choice
          label="크기 입력"
          value={wh.sizeMode}
          options={[
            { value: 'area', label: '면적 + 비율' },
            { value: 'dims', label: '가로 × 세로' },
          ]}
          onChange={(v) =>
            set((d) => {
              if (v === 'dims' && lastResult) {
                d.warehouse.widthM = Math.round(lastResult.buildingWm * 10) / 10
                d.warehouse.lengthM = Math.round(lastResult.buildingLm * 10) / 10
              }
              d.warehouse.sizeMode = v
            })
          }
          tip="면적과 가로:세로 비율로 넣거나, 실측 가로·세로 길이로 넣습니다"
        />
        {wh.sizeMode === 'area' ? (
          <>
            {g.mode === 'qtyToArea' ? (
              <p className="muted">면적은 결과로 계산됩니다 — 비율만 넣어 주세요.</p>
            ) : (
            <div className="row2">
              <NumField
                label="면적"
                field="warehouse.areaValue"
                value={wh.areaValue}
                unit={wh.areaUnit === 'pyeong' ? '평' : '㎡'}
                error={err('warehouse.areaValue')}
                onChange={(v) => set((d) => void (d.warehouse.areaValue = v))}
                tip="창고 바닥 전체 면적"
              />
              <Choice<AreaUnit>
                label="단위"
                value={wh.areaUnit}
                options={[
                  { value: 'pyeong', label: '평' },
                  { value: 'm2', label: '㎡' },
                ]}
                onChange={(u) =>
                  set((d) => {
                    d.warehouse.areaValue = Math.round(convertAreaValue(d.warehouse.areaValue, d.warehouse.areaUnit, u) * 100) / 100
                    d.warehouse.areaUnit = u
                  })
                }
              />
            </div>
            )}
            <div className="row2">
              <NumField label="가로 비율" value={wh.ratioW} error={err('warehouse.ratioW')} onChange={(v) => set((d) => void (d.warehouse.ratioW = v))} tip="창고 가로 : 세로 비율 중 가로 (랙 줄을 가로지르는 방향)" />
              <NumField label="세로 비율" value={wh.ratioL} error={err('warehouse.ratioL')} onChange={(v) => set((d) => void (d.warehouse.ratioL = v))} tip="창고 가로 : 세로 비율 중 세로 (랙 줄이 이어지는 방향)" />
            </div>
          </>
        ) : (
          <div className="row2">
            {g.mode === 'qtyToArea' && <p className="muted span2">가로·세로는 비율로만 씁니다.</p>}
            <NumField label="가로 W" value={wh.widthM} unit="m" error={err('warehouse.widthM')} onChange={(v) => set((d) => void (d.warehouse.widthM = v))} tip="랙 줄을 가로지르는 방향의 안쪽 길이" />
            <NumField label="세로 L" value={wh.lengthM} unit="m" error={err('warehouse.lengthM')} onChange={(v) => set((d) => void (d.warehouse.lengthM = v))} tip="랙 줄이 이어지는 방향의 안쪽 길이" />
          </div>
        )}
        <div className="row2">
          <NumField label="창고 높이" field="warehouse.heightMm" value={wh.heightMm} unit="mm" error={err('warehouse.heightMm')} onChange={(v) => set((d) => void (d.warehouse.heightMm = v))} tip="바닥에서 천장(또는 보 아래)까지 높이" />
          <NumField label="천장 여유" value={wh.ceilingClearMm} unit="mm" error={err('warehouse.ceilingClearMm')} onChange={(v) => set((d) => void (d.warehouse.ceilingClearMm = v))} tip="맨 위 적재물 윗면과 천장 사이에 비워 둘 높이 (스프링클러 등)" />
        </div>
        <div className="row2">
          <NumField label="보관(랙) 비율" value={wh.storageShare} error={err('warehouse.storageShare')} onChange={(v) => set((d) => void (d.warehouse.storageShare = v))} tip="창고 면적 중 랙을 놓는 몫 (보관 : 평치)" />
          <NumField label="평치 비율" value={wh.floorShare} error={err('warehouse.floorShare')} onChange={(v) => set((d) => void (d.warehouse.floorShare = v))} tip="입출고 대기·바닥 적재·주 동선으로 랙을 두지 않는 몫 (보관 : 평치)" />
        </div>
        <p className="derived">
          보관 {pct(wh.storageShare / (wh.storageShare + wh.floorShare))} · 평치 {pct(wh.floorShare / (wh.storageShare + wh.floorShare))}
        </p>
        <div>
        </div>
      </Section>

      <Section title="📦 파렛트" defaultOpen={false} summary={`${p.preset === 'custom' ? '직접' : p.preset} · ${fmt(loadHeightOf(p))}`}>
        <Choice<PalletPreset>
          label="규격"
          value={p.preset}
          options={[
            ...Object.entries(PALLET_PRESETS).map(([k, v]) => ({ value: k as PalletPreset, label: v.label })),
            { value: 'custom', label: '직접' },
          ]}
          onChange={(v) =>
            set((d) => {
              d.pallet.preset = v
              if (v !== 'custom') {
                Object.assign(d.pallet, { widthMm: PALLET_PRESETS[v].widthMm, depthMm: PALLET_PRESETS[v].depthMm, palletHeightMm: PALLET_PRESETS[v].palletHeightMm })
                d.rack.palletsPerBay = PALLET_PRESETS[v].perBay
              }
            })
          }
          tip="T11 1,100×1,100 · T12 1,200×1,000 (KS 일관수송용 표준, 국내 사용량 절반가량) · 유로 800×1,200 (800 면이 랙 앞면)"
        />
        <div className="row2">
          <NumField label="가로 (랙 앞면)" value={p.widthMm} unit="mm" error={err('pallet.widthMm')} onChange={(v) => set((d) => void Object.assign(d.pallet, { widthMm: v, preset: 'custom' }))} tip="랙 칸 안에서 옆으로 놓이는 길이" />
          <NumField label="세로 (랙 깊이)" value={p.depthMm} unit="mm" error={err('pallet.depthMm')} onChange={(v) => set((d) => void Object.assign(d.pallet, { depthMm: v, preset: 'custom' }))} tip="랙 앞뒤 방향 길이" />
        </div>
        <button type="button" className="link" onClick={() => set((d) => void Object.assign(d.pallet, { widthMm: d.pallet.depthMm, depthMm: d.pallet.widthMm, preset: 'custom' }))}>
          ↔ 가로·세로 바꾸기
        </button>
        <div className="row2">
          <NumField label="파렛트 높이" value={p.palletHeightMm} unit="mm" error={err('pallet.palletHeightMm')} onChange={(v) => set((d) => void Object.assign(d.pallet, { palletHeightMm: v, preset: 'custom' }))} tip="빈 파렛트의 높이" />
          <NumField label="적재물 높이 (화물)" value={p.cargoHeightMm} unit="mm" error={err('pallet.cargoHeightMm')} onChange={(v) => set((d) => void (d.pallet.cargoHeightMm = v))} tip="파렛트 위에 쌓은 화물 높이 (기본 1,500)" />
        </div>
        <p className="derived">
          전체 높이 {fmt(loadHeightOf(p))} mm · 단 높이 {fmt(loadHeightOf(p) + c.loadToBeamMm + r.beamHeightMm)} mm (적재물 + 빔 여유 + 로드빔)
        </p>
      </Section>

      <Section title="🗄 랙 규격" defaultOpen={false} summary={`${r.maxLevels}단 · ${r.planMode === 'auto' ? '자동 칸' : '직접 칸'}`}>
        <div className="row3">
          <NumField label="랙 높이" field="rack.heightMm" value={r.heightMm} unit="mm" error={err('rack.heightMm')} onChange={(v) => set((d) => void (d.rack.heightMm = v))} tip="업라이트(기둥 프레임) 높이" />
          <NumField label="로드빔 높이" value={r.beamHeightMm} unit="mm" error={err('rack.beamHeightMm')} onChange={(v) => set((d) => void (d.rack.beamHeightMm = v))} tip="파렛트를 받치는 가로 보의 높이" />
          <NumField label="최대 단수" value={r.maxLevels} unit="단" error={err('rack.maxLevels')} onChange={(v) => set((d) => void (d.rack.maxLevels = v))} tip="1단은 바닥. 로드빔 개수 = 단수 − 1" />
        </div>
        <Choice
          label="칸 규격"
          value={r.planMode}
          options={[
            { value: 'auto', label: '파렛트에서 자동' },
            { value: 'manual', label: '직접 입력' },
          ]}
          onChange={(v) => set((d) => void (d.rack.planMode = v))}
          tip="자동: 파렛트 크기 + 여유로 칸 폭·랙 깊이를 계산"
        />
        <Choice
          label="연결형 칸당 파렛트"
          field="rack.palletsPerBay"
          value={String(r.palletsPerBay)}
          options={[
            { value: '2', label: '2개' },
            { value: '3', label: '3개' },
          ]}
          onChange={(v) => set((d) => void (d.rack.palletsPerBay = Number(v)))}
          tip="연결형 칸 하나에 단마다 나란히 넣는 파렛트 수. 보통 T11·T12 는 2개, 유로 PLT(800) 는 3개. 파렛트 규격 버튼을 누르면 함께 바뀝니다"
        />
        {r.planMode === 'auto' ? (
          <div className="row3">
            <NumField label="업라이트 폭" value={r.uprightMm} unit="mm" error={err('rack.uprightMm')} onChange={(v) => set((d) => void (d.rack.uprightMm = v))} />
            <NumField label="좌우 여유" field="rack.sideGapMm" value={r.sideGapMm} unit="mm" error={err('rack.sideGapMm')} onChange={(v) => set((d) => void (d.rack.sideGapMm = v))} tip="파렛트와 업라이트, 파렛트와 파렛트 사이 간격. 권장 75mm 이상" />
            <NumField label="앞뒤 돌출" value={r.overhangMm} unit="mm" error={err('rack.overhangMm')} onChange={(v) => set((d) => void (d.rack.overhangMm = v))} tip="파렛트가 랙 앞·뒤로 나오는 길이(한쪽)" />
          </div>
        ) : (
          <div className="row3">
            <NumField label="독립형 칸폭" field="rack.manualIndBayMm" value={r.manualIndBayMm} unit="mm" error={err('rack.manualIndBayMm')} onChange={(v) => set((d) => void (d.rack.manualIndBayMm = v))} tip="파렛트 1개 칸" />
            <NumField label="연결형 칸폭" field="rack.manualConBayMm" value={r.manualConBayMm} unit="mm" error={err('rack.manualConBayMm')} onChange={(v) => set((d) => void (d.rack.manualConBayMm = v))} tip={`파렛트 ${r.palletsPerBay}개 칸. 칸 안 간격 권장 75mm 이상`} />
            <NumField label="랙 깊이" value={r.manualDepthMm} unit="mm" error={err('rack.manualDepthMm')} onChange={(v) => set((d) => void (d.rack.manualDepthMm = v))} />
          </div>
        )}
        <p className="derived">
          독립형 칸 {fmt(spec.indBayMm)} · 연결형 칸({r.palletsPerBay}개) {fmt(spec.conBayMm)} · 칸 안 간격 {fmt(bayGapOf(spec.conBayMm, r.uprightMm, r.palletsPerBay, p.widthMm))} · 랙 깊이 {fmt(spec.depthMm)} · 등맞대기 {fmt(spec.b2bDepthMm)} mm
        </p>
      </Section>

      <Section title="🚜 통로 · 여유" defaultOpen={false} summary={`${fmt(c.aisleMm)}${c.endAisleEnabled ? ' · 끝' : ''}${c.crossAisleEnabled ? ' · 교행' : ''}`}>
        <Choice<AislePreset>
          label="지게차"
          value={c.aislePreset}
          options={[
            ...Object.entries(AISLE_PRESETS).map(([k, v]) => ({ value: k as AislePreset, label: v.label })),
            { value: 'custom', label: '직접' },
          ]}
          onChange={(v) =>
            set((d) => {
              d.clearance.aislePreset = v
              if (v !== 'custom') d.clearance.aisleMm = AISLE_PRESETS[v].aisleMm
            })
          }
          tip="지게차 종류별 통로폭 참고값: 카운터밸런스 3,300 · 리치트럭 2,800 · VNA(협통로 전용 장비) 1,800mm. 실제 장비 사양으로 확인하세요"
        />
        <div className="row2">
          <NumField
            label="통로 폭"
            value={c.aisleMm}
            unit="mm"
            error={err('clearance.aisleMm')}
            onChange={(v) =>
              set((d) => {
                d.clearance.aisleMm = v
                d.clearance.aislePreset = 'custom'
              })
            }
            tip="랙과 랙 사이 지게차가 다니는 폭"
          />
          <NumField label="벽 ~ 랙 여유" value={c.wallToRackMm} unit="mm" error={err('clearance.wallToRackMm')} onChange={(v) => set((d) => void (d.clearance.wallToRackMm = v))} tip="벽(구역 경계)과 첫 랙 사이 간격" />
        </div>
        <div className="row2">
          <NumField label="등맞대기 간격" value={c.backToBackMm} unit="mm" error={err('clearance.backToBackMm')} onChange={(v) => set((d) => void (d.clearance.backToBackMm = v))} tip="뒤끼리 맞댄 두 랙 사이 간격" />
          <NumField label="적재물 ~ 빔 여유" field="clearance.loadToBeamMm" value={c.loadToBeamMm} unit="mm" error={err('clearance.loadToBeamMm')} onChange={(v) => set((d) => void (d.clearance.loadToBeamMm = v))} tip="적재물 윗면과 바로 위 로드빔 사이 간격" />
        </div>
        <Choice
          label="벽쪽 끝 통로"
          value={c.endAisleEnabled ? 'on' : 'off'}
          options={[
            { value: 'off', label: '없음' },
            { value: 'on', label: '넣기' },
          ]}
          onChange={(v) => set((d) => void (d.clearance.endAisleEnabled = v === 'on'))}
          tip="랙 줄이 벽에 닿는 끝에 줄을 가로지르는 지게차 통로를 하나 더 넣습니다 (통로끼리 오갈 수 있게)"
        />
        {c.endAisleEnabled && (
          <NumField label="끝 통로 폭" value={c.endAisleMm} unit="mm" error={err('clearance.endAisleMm')} onChange={(v) => set((d) => void (d.clearance.endAisleMm = v))} tip="벽쪽 끝 통로의 폭" />
        )}
        <Choice
          label="교행 통로"
          field="clearance.crossAisleEnabled"
          value={c.crossAisleEnabled ? 'on' : 'off'}
          options={[
            { value: 'off', label: '없음' },
            { value: 'on', label: '넣기' },
          ]}
          onChange={(v) => set((d) => void (d.clearance.crossAisleEnabled = v === 'on'))}
          tip="랙 줄이 너무 길면 중간을 끊고 지게차가 건너다닐 통로를 넣습니다"
        />
        {c.crossAisleEnabled && (
          <div className="row2">
            <NumField label="최대 연속 길이" value={c.maxRunMm} unit="mm" error={err('clearance.maxRunMm')} onChange={(v) => set((d) => void (d.clearance.maxRunMm = v))} tip="랙 줄이 끊기지 않고 이어질 수 있는 최대 길이 (참고값 40m)" />
            <NumField label="교행 통로 폭" value={c.crossAisleMm} unit="mm" error={err('clearance.crossAisleMm')} onChange={(v) => set((d) => void (d.clearance.crossAisleMm = v))} tip="줄을 가로지르는 통로의 폭" />
          </div>
        )}
      </Section>

      <Section title="🧭 배치 · 단수" defaultOpen={false} summary={`${g.orientation === 'alongL' ? '세로 방향' : '가로 방향'} · ${g.levelsMode === 'auto' ? '단수 자동' : `${g.levelsManual}단`}`}>
        <Choice<Orientation>
          label="랙 방향"
          value={g.orientation}
          options={[
            { value: 'alongL', label: '세로와 나란히' },
            { value: 'alongW', label: '가로와 나란히' },
          ]}
          onChange={(v) => set((d) => void (d.goal.orientation = v))}
          tip="랙 줄이 창고 세로(L) 또는 가로(W) 방향으로 이어지게 놓습니다"
        />
        <div className="row2">
          <Choice
            label="단수"
            value={g.levelsMode}
            options={[
              { value: 'auto', label: '자동' },
              { value: 'manual', label: '수동' },
            ]}
            onChange={(v) => set((d) => void (d.goal.levelsMode = v))}
            tip="자동: 높이·랙 조건으로 가능한 최대 단수"
          />
          {g.levelsMode === 'manual' && (
            <NumField label="수동 단수" value={g.levelsManual} unit="단" error={err('goal.levelsManual')} onChange={(v) => set((d) => void (d.goal.levelsManual = v))} />
          )}
        </div>
      </Section>

      <Section title="🏛 기둥" defaultOpen={false} summary={k.enabled ? `${fmt(k.spanXMm / 1000)}×${fmt(k.spanZMm / 1000)}m` : '없음'}>
        <Choice
          label="기둥"
          value={k.enabled ? 'on' : 'off'}
          options={[
            { value: 'off', label: '기둥 없음' },
            { value: 'on', label: '격자 기둥' },
          ]}
          onChange={(v) => set((d) => void (d.columns.enabled = v === 'on'))}
          tip="창고 안 기둥을 일정 간격 격자로 넣습니다. 외벽선 위 기둥은 벽 속으로 보고 뺍니다"
        />
        {k.enabled && (
          <>
            <Choice
              label="랙 배치"
              value={k.alignToColumns ? 'align' : 'free'}
              options={[
                { value: 'align', label: '기둥 맞춤 (통로폭 자동)' },
                { value: 'free', label: '일반' },
              ]}
              onChange={(v) => set((d) => void (d.columns.alignToColumns = v === 'align'))}
              tip="기둥 맞춤: 기둥 줄이 등맞대기 랙 한가운데 오도록 통로폭을 자동으로 맞춰, 통로 한가운데 기둥이 오지 않게 합니다"
            />
            <div className="row2">
              <NumField label="간격 (가로 W)" field="columns.spanXMm" value={k.spanXMm} unit="mm" error={err('columns.spanXMm')} onChange={(v) => set((d) => void (d.columns.spanXMm = v))} tip="창고 가로 방향 기둥 중심 간격" />
              <NumField label="간격 (세로 L)" field="columns.spanZMm" value={k.spanZMm} unit="mm" error={err('columns.spanZMm')} onChange={(v) => set((d) => void (d.columns.spanZMm = v))} tip="창고 세로 방향 기둥 중심 간격" />
            </div>
            <div className="row2">
              <NumField label="두께 (가로 W)" value={k.sizeXMm} unit="mm" error={err('columns.sizeXMm')} onChange={(v) => set((d) => void (d.columns.sizeXMm = v))} />
              <NumField label="두께 (세로 L)" value={k.sizeZMm} unit="mm" error={err('columns.sizeZMm')} onChange={(v) => set((d) => void (d.columns.sizeZMm = v))} />
            </div>
            <div className="row2">
              <NumField label="첫 기둥 (가로)" value={k.offsetXMm} unit="mm" error={err('columns.offsetXMm')} onChange={(v) => set((d) => void (d.columns.offsetXMm = v))} tip="외벽선에서 기둥 줄 중심까지 거리 (0 = 벽 위)" />
              <NumField label="첫 기둥 (세로)" value={k.offsetZMm} unit="mm" error={err('columns.offsetZMm')} onChange={(v) => set((d) => void (d.columns.offsetZMm = v))} tip="외벽선에서 기둥 줄 중심까지 거리 (0 = 벽 위)" />
            </div>
            <NumField label="기둥 ~ 랙 이격" value={k.rackGapMm} unit="mm" error={err('columns.rackGapMm')} onChange={(v) => set((d) => void (d.columns.rackGapMm = v))} tip="기둥과 랙 구조물 사이 최소 간격. 이 안에 걸리는 칸은 통째로 뺍니다" />
            <div className="stack">
              <Choice
                label="통로 기둥"
                value={k.aisleBlockMode}
                options={[
                  { value: 'deduct', label: '앞뒤 칸 차감' },
                  { value: 'warn', label: '경고만' },
                ]}
                onChange={(v) => set((d) => void (d.columns.aisleBlockMode = v))}
                tip="통로를 침범한 기둥 앞뒤 칸은 지게차 접근이 어렵다고 보고 수량에서 뺄지 정합니다"
              />
              <NumField label="접근 제한 범위" value={k.aisleBlockMarginMm} unit="mm" error={err('columns.aisleBlockMarginMm')} onChange={(v) => set((d) => void (d.columns.aisleBlockMarginMm = v))} tip="통로 기둥 앞뒤로 이 길이 안의 칸을 접근 제한으로 봅니다 (참고값)" />
            </div>
          </>
        )}
      </Section>
    </aside>
  )
}

function pct(n: number) {
  return Number.isFinite(n) ? `${Math.round(n * 1000) / 10}%` : '—'
}

function fmt(n: number) {
  return Number.isFinite(n) ? Math.round(n).toLocaleString() : '—'
}
