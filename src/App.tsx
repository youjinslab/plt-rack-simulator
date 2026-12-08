import { lazy, Suspense, useMemo, useRef, useState } from 'react'
import { calculate } from './engine'
import { scenarioAtArea } from './engine/reverse'
import { validate } from './engine/validate'
import type { CalcOutput, Result, Scenario } from './engine/types'
import { useScenario } from './store/scenario'
import { useReverse } from './useReverse'
import { SettingsPanel } from './components/SettingsPanel'
import { KpiCard } from './components/KpiCard'
import { BasisTable } from './components/BasisTable'
import { FloorPlan2D } from './components/FloorPlan2D'
import { Footer } from './components/Footer'
import { TopBar } from './components/TopBar'
import { PrintSheet } from './components/PrintSheet'
import { ComparePanel } from './components/ComparePanel'
import type { View3D } from './components/Scene3D'

const Scene3D = lazy(() => import('./components/Scene3D'))

/**
 * 화면 구성 (그림 중심형): 3D·평면도가 화면 전체(stage), 그 위에 떠 있는 요소들 —
 * 위 막대(topbar) · 왼쪽 설정 패널 · 오른쪽 핵심 숫자 카드 · 아래 도크 · 알림 · 근거 표/비교 창.
 */
export default function App() {
  const scenario = useScenario((s) => s.scenario)
  const update = useScenario((s) => s.update)
  const notice = useScenario((s) => s.notice)
  const setNotice = useScenario((s) => s.setNotice)
  const [tab, setTab] = useState<'3d' | '2d'>('3d')
  const [view, setView] = useState<View3D>('iso')
  const [panelOpen, setPanelOpen] = useState(true)
  const [sheet, setSheet] = useState<'none' | 'basis' | 'compare'>('none')

  const qtyMode = scenario.goal.mode === 'qtyToArea'
  const inputIssues = useMemo(() => validate(scenario), [scenario])
  const inputOk = !inputIssues.some((i) => i.level === 'error')
  const reverse = useReverse(qtyMode && inputOk ? scenario : null)
  const reverseOk = reverse.status === 'done' && reverse.result.status === 'ok' ? reverse.result : undefined

  // 화면에 그릴 정방향 설정: 역산 모드면 찾은 면적으로
  const forward: Scenario | null = useMemo(
    () => (qtyMode ? (reverseOk ? scenarioAtArea(scenario, reverseOk.areaPyeong) : null) : scenario),
    [qtyMode, reverseOk, scenario],
  )
  const out: CalcOutput | null = useMemo(() => (forward ? calculate(forward) : null), [forward])

  const lastValid = useRef<{ r: Result; s: Scenario } | null>(null)
  if (out?.ok && forward) lastValid.current = { r: out.result, s: forward }
  const shown = lastValid.current

  const issues = qtyMode ? [...inputIssues, ...(out && !out.ok ? out.issues : [])] : (out?.issues ?? inputIssues)
  const errors: Record<string, string> = {}
  for (const i of issues) if (i.level === 'error' && i.field) errors[i.field] = i.message
  const hasError = issues.some((i) => i.level === 'error')
  const warnings = (out?.ok ? out.issues : []).filter((i) => i.level === 'warning')
  const formErrors = issues.filter((i) => i.level === 'error' && !i.field)

  const reverseMsg =
    qtyMode && inputOk
      ? reverse.status !== 'done'
        ? '필요 면적을 찾는 중…'
        : reverse.result.status === 'noLevels'
          ? '높이 조건상 파렛트를 한 단도 쌓을 수 없어 면적을 구할 수 없습니다'
          : reverse.result.status === 'unreachable'
            ? '10만 평 안에서는 목표 수량을 담을 수 없습니다'
            : null
      : null
  const stale = hasError || (qtyMode && !reverseOk)
  const toggleSheet = (s: 'basis' | 'compare') => setSheet((cur) => (cur === s ? 'none' : s))

  return (
    <>
      <div className={'app' + (panelOpen ? ' panel-open' : '')}>
        {/* 그림 영역 — 화면 전체 */}
        <div className={'stage' + (stale ? ' stale' : '')}>
          {shown &&
            (tab === '3d' ? (
              <Suspense fallback={<div className="stage-msg">3D 불러오는 중…</div>}>
                <Scene3D r={shown.r} s={shown.s} view={view} />
              </Suspense>
            ) : (
              <FloorPlan2D r={shown.r} />
            ))}
        </div>

        <TopBar
          shown={shown}
          issues={warnings}
          canExport={!stale}
          tab={tab}
          compareOpen={sheet === 'compare'}
          onToggleCompare={() => toggleSheet('compare')}
        />

        {panelOpen ? (
          <SettingsPanel errors={errors} lastResult={shown?.r ?? null} onCollapse={() => setPanelOpen(false)} />
        ) : (
          <button type="button" className="panel-tab float" onClick={() => setPanelOpen(true)} title="설정 펼치기">
            ⚙ 설정 »
          </button>
        )}

        {shown && <KpiCard r={shown.r} reverse={qtyMode ? reverseOk : undefined} target={scenario.goal.targetPallets} />}

        {/* 알림 — 위 가운데 */}
        <div className="toasts">
          {notice && (
            <div className={'banner ' + notice.kind}>
              {notice.text}
              <button type="button" className="close" onClick={() => setNotice(null)} aria-label="닫기">
                ×
              </button>
            </div>
          )}
          {hasError && (
            <div className="banner error">
              입력값을 확인해 주세요. 그림과 숫자는 <b>마지막으로 올바르게 계산된 설정</b> 기준입니다.
              {formErrors.map((e) => (
                <div key={e.message}>{e.message}</div>
              ))}
            </div>
          )}
          {reverseMsg && <div className="banner warn">{reverseMsg}</div>}
          {warnings.map((w) => (
            <div key={w.code + w.message} className="banner warn">
              ⚠ {w.message}
            </div>
          ))}
        </div>

        {/* 아래 도크 */}
        <div className="dock float">
          <div className="seg">
            <button type="button" className={tab === '3d' ? 'on' : ''} onClick={() => setTab('3d')}>
              3D
            </button>
            <button type="button" className={tab === '2d' ? 'on' : ''} onClick={() => setTab('2d')}>
              평면도
            </button>
          </div>
          <button
            type="button"
            className="btn"
            onClick={() => update((d) => void (d.goal.orientation = d.goal.orientation === 'alongL' ? 'alongW' : 'alongL'))}
            title={`랙 줄 방향을 90° 돌립니다 (지금: 창고 ${scenario.goal.orientation === 'alongL' ? '세로' : '가로'} 방향)`}
          >
            ↻ 90° 회전
          </button>
          {tab === '3d' && (
            <div className="seg">
              {(
                [
                  ['iso', '사선'],
                  ['top', '위'],
                  ['front', '정면'],
                ] as [View3D, string][]
              ).map(([v, l]) => (
                <button key={v} type="button" className={view === v ? 'on' : ''} onClick={() => setView(v)}>
                  {l}
                </button>
              ))}
            </div>
          )}
          <button type="button" className={'btn' + (sheet === 'basis' ? ' on' : '')} onClick={() => toggleSheet('basis')}>
            ▤ 근거 표
          </button>
        </div>
        {tab === '3d' && <div className="stage-help">드래그 회전 · 휠 확대 · 오른쪽 드래그 이동</div>}

        {/* 떠 있는 창: 근거 표 / 비교 */}
        {sheet !== 'none' && (
          <div className="sheet float" role="dialog" aria-label={sheet === 'basis' ? '계산 근거 표' : 'A안 B안 비교'}>
            <div className="sheet-head">
              <b>{sheet === 'basis' ? '▤ 계산 근거 표' : '⚖ A안 vs B안 비교'}</b>
              <button type="button" className="icon-btn" onClick={() => setSheet('none')} aria-label="닫기">
                ✕
              </button>
            </div>
            <div className="sheet-body">
              {sheet === 'basis' ? shown && <BasisTable r={shown.r} /> : <ComparePanel current={scenario} />}
            </div>
          </div>
        )}

        <Footer />
      </div>
      {/* 인쇄 시 .app 은 숨기므로 인쇄 시트는 그 바깥에 둔다 */}
      {shown && !stale && <PrintSheet r={shown.r} s={shown.s} issues={warnings} />}
    </>
  )
}
