import { useEffect, useRef } from 'react'
import type { Issue } from '../engine/types'

/**
 * 경고 하나를 구분하는 열쇠. 숫자만 바뀐 것(간격 60 → 65mm)은 같은 경고로 본다 —
 * 값을 고치는 동안 팝업이 다시 뜨지 않도록. 다른 종류의 경고가 생기면 새 경고.
 */
export const issueKey = (i: Issue) => `${i.code}|${i.field ?? ''}|${i.message.replace(/[\d,.]+/g, '#')}`

/**
 * 설정 패널에서 해당 입력칸을 찾아 보여준다: 접힌 섹션을 펼치고, 스크롤해서 잠깐 강조한 뒤 초점을 준다.
 * 입력칸은 data-field="섹션.항목" 으로 표시해 둔다.
 */
export function revealField(field: string) {
  const el = document.querySelector<HTMLElement>(`[data-field="${CSS.escape(field)}"]`)
  if (!el) return false
  let p: HTMLElement | null = el
  while (p) {
    if (p instanceof HTMLDetailsElement) p.open = true
    p = p.parentElement
  }
  el.scrollIntoView({ block: 'center', behavior: 'smooth' })
  el.classList.remove('flash')
  void el.offsetWidth // 같은 칸을 다시 눌러도 강조가 다시 보이도록
  el.classList.add('flash')
  el.querySelector<HTMLElement>('input, button.on, button')?.focus({ preventScroll: true })
  return true
}

interface Props {
  issues: Issue[]
  onClose: () => void
  onOpenField: (field: string) => void
}

/** 계산은 되지만 확인이 필요한 항목을 모아 보여주는 팝업 */
export function WarningDialog({ issues, onClose, onOpenField }: Props) {
  const box = useRef<HTMLDivElement>(null)
  useEffect(() => {
    const esc = (e: KeyboardEvent) => e.key === 'Escape' && onClose()
    document.addEventListener('keydown', esc)
    box.current?.focus()
    return () => document.removeEventListener('keydown', esc)
  }, [onClose])
  return (
    <div className="warn-backdrop" onMouseDown={(e) => e.target === e.currentTarget && onClose()}>
      <div className="warn-dialog" role="alertdialog" aria-modal="true" aria-labelledby="warn-title" tabIndex={-1} ref={box}>
        <div className="warn-head">
          <b id="warn-title">⚠ 확인이 필요한 항목 {issues.length}건</b>
          <button type="button" className="icon-btn" onClick={onClose} aria-label="닫기">
            ✕
          </button>
        </div>
        <p className="warn-sub">계산은 됐지만 실제 설치·운영에서 문제가 될 수 있는 항목입니다.</p>
        <ul className="warn-list">
          {issues.map((i) => (
            <li key={issueKey(i)} className="warn-item">
              <b>{i.message}</b>
              {i.fix && <span className="warn-fix">{i.fix}</span>}
              {i.field && (
                <button type="button" className="btn sm" onClick={() => onOpenField(i.field!)}>
                  설정 열기 →
                </button>
              )}
            </li>
          ))}
        </ul>
        <div className="warn-foot">
          <button type="button" className="btn pri" onClick={onClose}>
            확인
          </button>
        </div>
      </div>
    </div>
  )
}
