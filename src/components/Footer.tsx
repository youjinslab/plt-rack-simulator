import { CALC_VERSION } from '../engine/version'
import { DISCLAIMER, SOURCE } from '../engine/notice'

export function Footer({ onFeedback }: { onFeedback: () => void }) {
  return (
    <footer className="foot">
      <p>{DISCLAIMER}</p>
      <p className="muted">
        {SOURCE} · 계산 엔진 {CALC_VERSION} · MIT License
      </p>
      <button type="button" className="fb-open" onClick={onFeedback} title="수정·개선이 필요한 점을 메일로 보내기">
        ✉ 개선 요청
      </button>
    </footer>
  )
}
