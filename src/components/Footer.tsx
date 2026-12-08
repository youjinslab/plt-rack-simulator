import { CALC_VERSION } from '../engine/version'
import { DISCLAIMER, SOURCE } from '../engine/notice'

export function Footer() {
  return (
    <footer className="foot">
      <p>{DISCLAIMER}</p>
      <p className="muted">
        {SOURCE} · 계산 엔진 {CALC_VERSION} · MIT License
      </p>
    </footer>
  )
}
