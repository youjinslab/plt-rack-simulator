import { useEffect, useRef, useState, type ReactNode } from 'react'
import type { Issue, Result, Scenario } from '../engine/types'
import { CALC_VERSION } from '../engine/version'
import { buildCsv } from '../io/csv'
import { downloadBlob, grab2D, grab3D, safeName, stamp, withFooter } from '../io/capture'
import { MAX_LINK_LENGTH, shareUrl } from '../io/share'
import { deleteSaved, listSaved, loadSaved, saveScenario } from '../io/storage'
import { useScenario } from '../store/scenario'
import { int } from './format'

interface Props {
  shown: { r: Result; s: Scenario } | null
  issues: Issue[]
  canExport: boolean
  tab: '3d' | '2d'
  compareOpen: boolean
  onToggleCompare: () => void
  onOpenWarnings: () => void
}

/** 버튼을 누르면 아래로 펼쳐지는 작은 메뉴. 바깥을 누르면 닫힌다 */
function Menu({ label, primary, children, disabled }: { label: ReactNode; primary?: boolean; children: (close: () => void) => ReactNode; disabled?: boolean }) {
  const [open, setOpen] = useState(false)
  const ref = useRef<HTMLDivElement>(null)
  useEffect(() => {
    if (!open) return
    const h = (e: MouseEvent) => ref.current && !ref.current.contains(e.target as Node) && setOpen(false)
    document.addEventListener('mousedown', h)
    return () => document.removeEventListener('mousedown', h)
  }, [open])
  return (
    <div className="menu" ref={ref}>
      <button type="button" className={'btn' + (primary ? ' pri' : '') + (open ? ' open' : '')} disabled={disabled} onClick={() => setOpen((v) => !v)}>
        {label} <span className="caret">▾</span>
      </button>
      {open && <div className="menu-pop">{children(() => setOpen(false))}</div>}
    </div>
  )
}

export function TopBar({ shown, issues, canExport, tab, compareOpen, onToggleCompare, onOpenWarnings }: Props) {
  const scenario = useScenario((s) => s.scenario)
  const update = useScenario((s) => s.update)
  const load = useScenario((s) => s.load)
  const setNotice = useScenario((s) => s.setNotice)
  const [saved, setSaved] = useState(() => listSaved(localStorage))
  const say = (kind: 'info' | 'warn' | 'error', text: string) => setNotice({ kind, text })
  const base = `${safeName(scenario.name)}_${stamp()}`
  const block = !canExport || !shown
  const mode = scenario.goal.mode

  const copyLink = async () => {
    const url = shareUrl(scenario)
    if (url.length > MAX_LINK_LENGTH) say('warn', `링크가 ${url.length.toLocaleString()}자로 깁니다. 메신저에서 잘릴 수 있으니 받는 쪽에서 링크 전체가 열리는지 확인해 주세요.`)
    try {
      await navigator.clipboard.writeText(url)
      if (url.length <= MAX_LINK_LENGTH) say('info', '공유 링크를 복사했습니다. 받은 사람이 열면 같은 설정·결과가 나옵니다.')
    } catch {
      window.prompt('아래 링크를 복사해 주세요', url)
    }
  }

  const summary = shown
    ? `${shown.s.name} · 총 ${int(shown.r.total)} PLT (${shown.r.rows}줄 × ${shown.r.slots}자리 × ${shown.r.levels}단) · 면적 ${int(shown.r.areaPyeong)}평 · 평당 ${shown.r.perPyeong.toFixed(1)} PLT`
    : ''

  const exportPng = async () => {
    if (!shown) return
    try {
      let img: HTMLCanvasElement | null
      if (tab === '3d') img = grab3D()
      else {
        const svg = document.querySelector<SVGSVGElement>('.stage .plan svg')
        img = svg ? await grab2D(svg) : null
      }
      if (!img) return say('error', '그림을 찾지 못했습니다. 3D 가 다 그려진 뒤 다시 눌러 주세요.')
      withFooter(img, summary, CALC_VERSION).toBlob((b) => b && downloadBlob(b, `${base}_${tab === '3d' ? '3D' : '평면도'}.png`), 'image/png')
    } catch (e) {
      say('error', (e as Error).message)
    }
  }

  return (
    <header className="topbar float">
      <div className="logo">
        <b>▦</b>
        <span>PLT Rack Simulator</span>
      </div>
      <div className="seg big">
        <button type="button" className={mode === 'areaToQty' ? 'on' : ''} onClick={() => update((d) => void (d.goal.mode = 'areaToQty'))}>
          면적 → 수량
        </button>
        <button type="button" className={mode === 'qtyToArea' ? 'on' : ''} onClick={() => update((d) => void (d.goal.mode = 'qtyToArea'))}>
          수량 → 필요 면적
        </button>
      </div>
      {issues.length > 0 && (
        <button type="button" className="btn warn-chip" onClick={onOpenWarnings} title="확인이 필요한 항목 보기">
          ⚠ {issues.length}
        </button>
      )}
      <div className="grow" />

      <Menu label="💾 저장">
        {(close) => (
          <div className="save-pop">
            <label className="muted">설정 이름</label>
            <div className="save-row">
              <input value={scenario.name} onChange={(e) => update((d) => void (d.name = e.target.value))} aria-label="설정 이름" />
              <button
                type="button"
                className="btn pri"
                onClick={() => {
                  setSaved(saveScenario(localStorage, scenario))
                  say('info', `"${scenario.name.trim() || '이름 없는 설정'}" 을(를) 이 브라우저에 저장했습니다.`)
                }}
              >
                저장
              </button>
            </div>
            <div className="muted small">이 브라우저에 저장됩니다 · 같은 이름이면 덮어씀</div>
            <div className="saved-list">
              {saved.length === 0 && <div className="muted small">저장된 설정이 없습니다</div>}
              {saved.map((x) => (
                <div key={x.name} className="saved-item">
                  <button
                    type="button"
                    className="saved-name"
                    title="불러오기"
                    onClick={() => {
                      try {
                        const d = loadSaved(localStorage, x.name)
                        load(d.scenario, d.calcChanged ? { kind: 'warn', text: `저장할 때의 계산 엔진(${d.calcVersion})과 달라 결과가 다를 수 있습니다.` } : { kind: 'info', text: `"${x.name}" 을(를) 불러왔습니다.` })
                        close()
                      } catch (e) {
                        say('error', (e as Error).message)
                      }
                    }}
                  >
                    {x.name}
                    <small>{new Date(x.savedAt).toLocaleString('ko-KR', { dateStyle: 'short', timeStyle: 'short' })}</small>
                  </button>
                  <button
                    type="button"
                    className="icon-btn"
                    title="지우기"
                    aria-label={`${x.name} 지우기`}
                    onClick={() => {
                      setSaved(deleteSaved(localStorage, x.name))
                      say('info', `"${x.name}" 을(를) 목록에서 지웠습니다.`)
                    }}
                  >
                    ✕
                  </button>
                </div>
              ))}
            </div>
          </div>
        )}
      </Menu>
      <button type="button" className={'btn' + (compareOpen ? ' on' : '')} onClick={onToggleCompare} title="두 안을 나란히 비교">
        ⚖ 비교
      </button>
      <button type="button" className="btn" disabled={block} onClick={copyLink} title="현재 설정이 담긴 링크 복사">
        🔗 공유
      </button>
      <Menu label="⬇ 내보내기" primary disabled={block}>
        {(close) => (
          <div className="menu-list">
            <button
              type="button"
              onClick={() => {
                if (shown) downloadBlob(new Blob([buildCsv(shown.s, shown.r, issues, CALC_VERSION)], { type: 'text/csv;charset=utf-8' }), `${base}.csv`)
                close()
              }}
            >
              <b>CSV</b>
              <span>입력·결과·근거·면책 (엑셀)</span>
            </button>
            <button
              type="button"
              onClick={() => {
                exportPng()
                close()
              }}
            >
              <b>PNG</b>
              <span>지금 보는 {tab === '3d' ? '3D' : '평면도'} 그림</span>
            </button>
            <button
              type="button"
              onClick={() => {
                close()
                setTimeout(() => window.print(), 50)
              }}
            >
              <b>PDF (인쇄)</b>
              <span>A4 가로 1장 요약</span>
            </button>
          </div>
        )}
      </Menu>
    </header>
  )
}
