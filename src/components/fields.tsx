import { useEffect, useRef, useState, type ReactNode } from 'react'
import { createPortal } from 'react-dom'

/**
 * 물음표 버튼: 누르면 설명 상자가 열린다 (다시 누르기·바깥 누르기·Esc·스크롤로 닫힘).
 * 패널(반투명 효과가 fixed 위치 기준을 바꿈)에 갇히지 않도록 body 에 직접 그린다.
 */
export function Tip({ text, label }: { text: string; label: string }) {
  const [pos, setPos] = useState<{ left: number; top: number } | null>(null)
  const btn = useRef<HTMLButtonElement>(null)
  useEffect(() => {
    if (!pos) return
    const close = (e: Event) => {
      if (e instanceof MouseEvent && btn.current?.contains(e.target as Node)) return
      setPos(null)
    }
    const esc = (e: KeyboardEvent) => e.key === 'Escape' && setPos(null)
    document.addEventListener('mousedown', close)
    document.addEventListener('scroll', close, true)
    document.addEventListener('keydown', esc)
    return () => {
      document.removeEventListener('mousedown', close)
      document.removeEventListener('scroll', close, true)
      document.removeEventListener('keydown', esc)
    }
  }, [pos])
  return (
    <>
      <button
        ref={btn}
        type="button"
        className={'tip' + (pos ? ' on' : '')}
        aria-label={`${label} 설명`}
        aria-expanded={!!pos}
        onClick={(e) => {
          e.preventDefault() // label 안에 있어도 입력칸으로 초점이 가지 않게
          e.stopPropagation()
          if (pos) return setPos(null)
          const r = e.currentTarget.getBoundingClientRect()
          setPos({ left: Math.max(8, Math.min(r.left - 12, window.innerWidth - 268)), top: r.bottom + 6 })
        }}
      >
        ?
      </button>
      {pos &&
        createPortal(
          <span className="tip-pop" role="tooltip" style={{ left: pos.left, top: pos.top }}>
            <b>{label}</b>
            {text}
          </span>,
          document.body,
        )}
    </>
  )
}

interface NumFieldProps {
  label: string
  value: number
  onChange: (v: number) => void
  unit?: string
  tip?: string
  error?: string
  /** 화면 숫자 = 저장값 × scale (예: 비율 0.1 → 10 %) */
  scale?: number
  step?: number
  disabled?: boolean
  /** 경고 팝업의 「설정 열기」가 찾아오는 표시 (예: rack.sideGapMm) */
  field?: string
}

/** 숫자 입력칸. 입력 중인 글자는 그대로 두고, 숫자로 읽히면 바로 반영한다. 읽히지 않으면 NaN 을 넘겨 검증 오류로 표시. */
export function NumField({ label, value, onChange, unit, tip, error, scale = 1, step, disabled, field }: NumFieldProps) {
  const shown = Number.isFinite(value) ? round(value * scale) : NaN
  const [text, setText] = useState(Number.isFinite(shown) ? String(shown) : '')
  useEffect(() => {
    const parsed = parse(text)
    if (!(Number.isFinite(parsed) && Math.abs(parsed - shown) < 1e-9) && Number.isFinite(shown)) setText(String(shown))
    // 저장값이 밖에서 바뀌었을 때만 입력 글자를 다시 맞춘다 (text 는 의도적으로 의존성에서 뺌)
  }, [shown])
  return (
    <label className={'field' + (error ? ' has-error' : '')} data-field={field}>
      <span className="field-label">
        <span className="field-text">{label}</span>
        {tip && <Tip text={tip} label={label} />}
      </span>
      <span className="field-input">
        <input
          inputMode="decimal"
          value={text}
          disabled={disabled}
          step={step}
          onChange={(e) => {
            setText(e.target.value)
            const n = parse(e.target.value)
            onChange(Number.isFinite(n) ? n / scale : NaN)
          }}
        />
        {unit && <span className="unit">{unit}</span>}
      </span>
      {error && <span className="field-error">{error}</span>}
    </label>
  )
}

function parse(s: string): number {
  const t = s.replace(/,/g, '').trim()
  return t === '' ? NaN : Number(t)
}
function round(v: number): number {
  return Math.round(v * 1e6) / 1e6
}

interface ChoiceProps<T extends string> {
  label: string
  value: T
  options: { value: T; label: string }[]
  onChange: (v: T) => void
  tip?: string
  field?: string
}

export function Choice<T extends string>({ label, value, options, onChange, tip, field }: ChoiceProps<T>) {
  return (
    <div className="field" data-field={field}>
      <span className="field-label">
        <span className="field-text">{label}</span>
        {tip && <Tip text={tip} label={label} />}
      </span>
      <div className="seg">
        {options.map((o) => (
          <button key={o.value} type="button" className={o.value === value ? 'on' : ''} onClick={() => onChange(o.value)}>
            {o.label}
          </button>
        ))}
      </div>
    </div>
  )
}

export function Section({ title, children, defaultOpen = true, summary }: { title: string; children: ReactNode; defaultOpen?: boolean; summary?: string }) {
  return (
    <details className="section" open={defaultOpen}>
      <summary>
        <span className="sec-title">{title}</span>
        {summary && <span className="sec-sum">{summary}</span>}
      </summary>
      <div className="section-body">{children}</div>
    </details>
  )
}
