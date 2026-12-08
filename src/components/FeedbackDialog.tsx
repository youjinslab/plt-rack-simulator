import { useEffect, useRef, useState } from 'react'
import { CALC_VERSION } from '../engine/version'
import { shareUrl } from '../io/share'
import { useScenario } from '../store/scenario'

/**
 * 개선 요청 팝업 — /api/contact(Vercel 서버 함수)로 보낸다.
 * 받는 메일 주소는 여기(화면·코드)에 없다. 서버 함수가 환경 변수에서 읽어 Resend 로 보낸다.
 */
const TYPES = ['개선 요청', '오류 신고', '문의', '기타'] as const
const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/
const PHONE_RE = /^[0-9+\-() ]{7,30}$/
const MAX = 3000

export function FeedbackDialog({ onClose }: { onClose: () => void }) {
  const scenario = useScenario((s) => s.scenario)
  const [type, setType] = useState<(typeof TYPES)[number]>('개선 요청')
  const [name, setName] = useState('')
  const [email, setEmail] = useState('')
  const [phone, setPhone] = useState('')
  const [message, setMessage] = useState('')
  const [withLink, setWithLink] = useState(true)
  const [agree, setAgree] = useState(false)
  const [website, setWebsite] = useState('') // 로봇만 채우는 숨은 칸
  const [err, setErr] = useState('')
  const [sending, setSending] = useState(false)
  const [done, setDone] = useState(false)
  const first = useRef<HTMLTextAreaElement>(null)

  useEffect(() => {
    first.current?.focus()
    const esc = (e: KeyboardEvent) => e.key === 'Escape' && onClose()
    document.addEventListener('keydown', esc)
    return () => document.removeEventListener('keydown', esc)
  }, [onClose])

  const hasContact = !!(name.trim() || email.trim() || phone.trim())
  const check = () => {
    if (message.trim().length < 5) return '내용은 5자 이상 적어 주세요.'
    if (email.trim() && !EMAIL_RE.test(email.trim())) return '이메일 주소를 확인해 주세요.'
    if (phone.trim() && !PHONE_RE.test(phone.trim())) return '연락처를 확인해 주세요. (숫자와 - 만)'
    if (hasContact && !agree) return '이름·이메일·연락처를 남기려면 개인정보 수집·이용에 동의해 주세요.'
    return ''
  }

  const submit = async (e: React.FormEvent) => {
    e.preventDefault()
    const bad = check()
    setErr(bad)
    if (bad) return
    setSending(true)
    try {
      const res = await fetch('/api/contact', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ type, name, email, phone, message, agree, website, version: CALC_VERSION, link: withLink ? shareUrl(scenario) : '' }),
      })
      const out = await res.json().catch(() => ({}))
      if (!res.ok || !out.ok) throw new Error(out.error || '')
      setDone(true)
    } catch (x) {
      setErr((x as Error).message || '보내지 못했습니다. 잠시 뒤 다시 보내 주세요.')
    } finally {
      setSending(false)
    }
  }

  return (
    <div className="warn-backdrop" onMouseDown={(e) => e.target === e.currentTarget && onClose()}>
      <div className="fb-dialog" role="dialog" aria-modal="true" aria-labelledby="fb-title">
        <div className="warn-head">
          <b id="fb-title">✉ 개선 요청</b>
          <button type="button" className="icon-btn" onClick={onClose} aria-label="닫기">
            ✕
          </button>
        </div>
        {done ? (
          <div className="fb-done">
            <div className="fb-ok" aria-hidden="true">
              ✓
            </div>
            <b>잘 전달되었습니다</b>
            <p>보내 주셔서 감사합니다.</p>
            {hasContact ? (
              <p>
                확인하고 수정한 뒤 <b>남겨 주신 메일·연락처로 회신드리겠습니다.</b>
              </p>
            ) : (
              <p>연락처를 남기지 않으셔서 따로 회신드리지는 못합니다. 고친 내용은 다음 버전에 반영하겠습니다.</p>
            )}
            <div className="warn-foot">
              <button type="button" className="btn pri" onClick={onClose}>
                닫기
              </button>
            </div>
          </div>
        ) : (
          <form onSubmit={submit} noValidate>
            <p className="fb-lead">
              수정하거나 더 좋아졌으면 하는 점을 알려 주세요. 만든 사람에게 메일로 바로 전달됩니다.
              <br />
              <b>보내는 분의 메일이나 연락처를 남겨 주시면, 수정한 뒤 메일로 회신드리겠습니다.</b>
            </p>
            <div className="seg fb-types" role="radiogroup" aria-label="유형">
              {TYPES.map((t) => (
                <button key={t} type="button" role="radio" aria-checked={type === t} className={type === t ? 'on' : ''} onClick={() => setType(t)}>
                  {t}
                </button>
              ))}
            </div>
            <label className="fb-label" htmlFor="fb-msg">
              내용 <i>*</i> <small>(5자 이상)</small>
            </label>
            <textarea
              id="fb-msg"
              ref={first}
              maxLength={MAX}
              value={message}
              onChange={(e) => setMessage(e.target.value)}
              placeholder="어느 화면의 어떤 부분인지, 어떻게 바뀌면 좋을지 적어 주세요."
            />
            <div className="fb-count">
              {message.length.toLocaleString()} / {MAX.toLocaleString()}
            </div>
            <div className="fb-three">
              <label>
                <span className="fb-label">이름</span>
                <input value={name} maxLength={40} autoComplete="name" onChange={(e) => setName(e.target.value)} />
              </label>
              <label>
                <span className="fb-label">이메일</span>
                <input type="email" value={email} maxLength={120} autoComplete="email" placeholder="회신 받을 주소" onChange={(e) => setEmail(e.target.value)} />
              </label>
              <label>
                <span className="fb-label">연락처</span>
                <input type="tel" value={phone} maxLength={30} autoComplete="tel" placeholder="010-0000-0000" onChange={(e) => setPhone(e.target.value)} />
              </label>
            </div>
            <p className="fb-hint">이름·이메일·연락처는 모두 선택입니다. 회신을 원하시면 이메일이나 연락처 중 하나를 적어 주세요.</p>
            <label className="fb-check">
              <input type="checkbox" checked={withLink} onChange={(e) => setWithLink(e.target.checked)} />
              지금 화면의 설정(면적·파렛트·랙 등)을 함께 보내기 <small>— 같은 결과를 보고 확인할 수 있습니다</small>
            </label>
            <input className="fb-hp" tabIndex={-1} autoComplete="off" aria-hidden="true" value={website} onChange={(e) => setWebsite(e.target.value)} />
            <div className={'fb-agree' + (hasContact ? '' : ' off')}>
              <p>
                수집 항목: 이름·이메일·연락처(적은 것만) / 목적: 요청 확인과 회신 / 보관: 회신을 마친 뒤 지체 없이 삭제(최대 1년). 내용은 메일 발송 서비스(Resend)를 거쳐
                전달됩니다. 동의하지 않으셔도 연락처 없이 보낼 수 있습니다.
              </p>
              <label className="fb-check">
                <input type="checkbox" checked={agree} onChange={(e) => setAgree(e.target.checked)} />
                개인정보 수집·이용에 동의합니다 {hasContact && <i>*</i>}
              </label>
            </div>
            {err && (
              <p className="fb-err" role="alert">
                {err}
              </p>
            )}
            <div className="warn-foot fb-acts">
              <button type="button" className="btn" onClick={onClose}>
                취소
              </button>
              <button type="submit" className="btn pri" disabled={sending}>
                {sending ? '보내는 중…' : '보내기'}
              </button>
            </div>
          </form>
        )}
      </div>
    </div>
  )
}
