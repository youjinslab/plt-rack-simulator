/**
 * 개선 요청 받기 — Vercel 서버 함수 (POST /api/contact)
 * 화면 하단 「개선 요청」 팝업(src/components/FeedbackDialog.tsx)이 보낸 내용을 검사한 뒤 Resend 로 메일을 보낸다.
 *
 * 받는 주소와 열쇠는 코드·화면에 쓰지 않는다 (공개 저장소). Vercel 프로젝트 → Settings → Environment Variables 에서만 정한다.
 *   RESEND_API_KEY  Resend 에서 만든 API 키 (필수)
 *   CONTACT_TO      받을 메일 주소 (필수) — 도메인 인증 없이 onboarding@resend.dev 로 보내면 Resend 가입 메일과 같아야 한다
 *   CONTACT_FROM    보내는 사람 (선택, 기본 「PLT Rack Simulator <onboarding@resend.dev>」)
 * 로컬(npm run dev)에서는 vite.config.ts 가 같은 함수를 붙여 주며, 값은 .env.local 에서 읽는다 (git 제외).
 */
const TYPES = ['개선 요청', '오류 신고', '문의', '기타']
const LIMIT = { name: 40, email: 120, phone: 30, message: 3000, link: 6000 }
const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/
const PHONE_RE = /^[0-9+\-() ]{7,30}$/

// 같은 곳에서 연달아 보내기 막기 — 서버 인스턴스 안에서만 기억하는 가벼운 장치
const WINDOW_MS = 60_000
const MAX_PER_WINDOW = 3
const recent = new Map()
const tooMany = (ip) => {
  const now = Date.now()
  const list = (recent.get(ip) ?? []).filter((t) => now - t < WINDOW_MS)
  list.push(now)
  recent.set(ip, list)
  if (recent.size > 1000) recent.clear()
  return list.length > MAX_PER_WINDOW
}

const esc = (s) => s.replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c])
const clean = (v, max) => String(v ?? '').replace(/\r\n?/g, '\n').trim().slice(0, max)
const oneLine = (s) => s.replace(/\s+/g, ' ')

export default async function handler(req, res) {
  const reply = (status, body) => res.status(status).json(body)
  if (req.method !== 'POST') {
    res.setHeader('Allow', 'POST')
    return reply(405, { ok: false, error: '잘못된 요청입니다.' })
  }

  const { RESEND_API_KEY, CONTACT_TO, CONTACT_FROM } = process.env
  if (!RESEND_API_KEY || !CONTACT_TO) {
    console.error('contact: RESEND_API_KEY 또는 CONTACT_TO 가 설정되지 않음')
    return reply(503, { ok: false, error: '지금은 보낼 수 없습니다. 잠시 뒤 다시 보내 주세요.' })
  }

  let body = req.body
  if (typeof body === 'string') {
    try {
      body = JSON.parse(body)
    } catch {
      body = null
    }
  }
  if (!body || typeof body !== 'object') return reply(400, { ok: false, error: '잘못된 요청입니다.' })

  // 사람 눈에 안 보이는 칸을 채웠으면 로봇 — 보낸 척만 한다
  if (clean(body.website, 200)) return reply(200, { ok: true })

  const ip = String(req.headers['x-forwarded-for'] ?? '').split(',')[0].trim() || 'unknown'
  if (tooMany(ip)) return reply(429, { ok: false, error: '잠시 뒤 다시 보내 주세요.' })

  const type = TYPES.includes(body.type) ? body.type : '기타'
  const name = oneLine(clean(body.name, LIMIT.name))
  const email = clean(body.email, LIMIT.email)
  const phone = oneLine(clean(body.phone, LIMIT.phone))
  const message = clean(body.message, LIMIT.message)
  // 지금 설정 링크 — 이 앱 주소로 시작하는 것만 받는다
  const rawLink = oneLine(clean(body.link, LIMIT.link))
  const origin = `https://${req.headers['x-forwarded-host'] ?? req.headers.host ?? ''}`
  const link = rawLink.startsWith('http://localhost') || rawLink.startsWith(origin + '/') ? rawLink : ''

  if (email && !EMAIL_RE.test(email)) return reply(400, { ok: false, error: '이메일 주소를 확인해 주세요.' })
  if (phone && !PHONE_RE.test(phone)) return reply(400, { ok: false, error: '연락처를 확인해 주세요.' })
  if (message.length < 5) return reply(400, { ok: false, error: '내용은 5자 이상 적어 주세요.' })
  if ((name || email || phone) && body.agree !== true && body.agree !== 'on')
    return reply(400, { ok: false, error: '개인정보 수집·이용에 동의해 주세요.' })

  const at = new Date().toLocaleString('ko-KR', { timeZone: 'Asia/Seoul', dateStyle: 'medium', timeStyle: 'short' })
  const rows = [
    ['유형', type],
    ['이름', name || '(없음)'],
    ['이메일', email || '(없음)'],
    ['연락처', phone || '(없음)'],
    ['보낸 시각', `${at} (한국 시간)`],
    ['계산 엔진', oneLine(clean(body.version, 20)) || '(알 수 없음)'],
  ]
  const text = `${rows.map(([k, v]) => `${k}: ${v}`).join('\n')}\n\n내용:\n${message}\n${link ? `\n보낸 사람의 설정 링크:\n${link}\n` : ''}`
  const html =
    `<table style="border-collapse:collapse;font-size:14px">${rows
      .map(([k, v]) => `<tr><th style="text-align:left;padding:4px 12px 4px 0;color:#5f6368">${k}</th><td style="padding:4px 0">${esc(v)}</td></tr>`)
      .join('')}</table>` +
    `<p style="margin:16px 0 4px;color:#5f6368;font-size:13px">내용</p>` +
    `<div style="white-space:pre-wrap;font-size:15px;line-height:1.6;border-left:3px solid #f08c1a;padding-left:12px">${esc(message)}</div>` +
    (link ? `<p style="margin:16px 0 0;font-size:13px"><a href="${esc(link)}">보낸 사람의 설정 그대로 열기</a></p>` : '')

  try {
    const r = await fetch('https://api.resend.com/emails', {
      method: 'POST',
      headers: { Authorization: `Bearer ${RESEND_API_KEY}`, 'Content-Type': 'application/json' },
      body: JSON.stringify({
        from: CONTACT_FROM || 'PLT Rack Simulator <onboarding@resend.dev>',
        to: [CONTACT_TO],
        ...(email ? { reply_to: email } : {}),
        subject: `[PLT Rack Simulator] ${type}${name ? ` — ${name}` : ''}`,
        text,
        html,
      }),
    })
    if (!r.ok) {
      console.error('contact: Resend 실패', r.status, await r.text().catch(() => ''))
      return reply(502, { ok: false, error: '보내지 못했습니다. 잠시 뒤 다시 보내 주세요.' })
    }
  } catch (x) {
    console.error('contact: Resend 연결 실패', x)
    return reply(502, { ok: false, error: '보내지 못했습니다. 잠시 뒤 다시 보내 주세요.' })
  }
  return reply(200, { ok: true })
}
