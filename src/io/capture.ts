import { DISCLAIMER, SOURCE } from '../engine/notice'

/**
 * 3D 캔버스 캡처 함수. Scene3D 가 열려 있을 때 등록한다.
 * WebGL 은 그린 직후 버퍼를 비우므로, 다시 그린 뒤 같은 틱에서 복사본 캔버스로 옮긴다.
 */
let capture3D: (() => HTMLCanvasElement) | null = null
export function registerCapture3D(fn: (() => HTMLCanvasElement) | null) {
  capture3D = fn
}

export function grab3D(): HTMLCanvasElement | null {
  return capture3D ? capture3D() : null
}

/** 2D 평면도 SVG → 캔버스 */
export async function grab2D(svg: SVGSVGElement, width = 1800): Promise<HTMLCanvasElement> {
  const vb = svg.viewBox.baseVal
  const height = Math.round((width * vb.height) / vb.width)
  const clone = svg.cloneNode(true) as SVGSVGElement
  clone.setAttribute('width', String(width))
  clone.setAttribute('height', String(height))
  clone.setAttribute('xmlns', 'http://www.w3.org/2000/svg')
  const src = 'data:image/svg+xml;charset=utf-8,' + encodeURIComponent(new XMLSerializer().serializeToString(clone))
  const img = new Image()
  await new Promise<void>((ok, fail) => {
    img.onload = () => ok()
    img.onerror = () => fail(new Error('평면도 그림을 만들지 못했습니다'))
    img.src = src
  })
  const c = document.createElement('canvas')
  c.width = width
  c.height = height
  const ctx = c.getContext('2d')!
  ctx.fillStyle = '#ffffff'
  ctx.fillRect(0, 0, width, height)
  ctx.drawImage(img, 0, 0)
  return c
}

/** 그림 아래에 요약·면책·출처·계산 버전 줄을 붙인다 */
export function withFooter(src: HTMLCanvasElement, summary: string, version: string): HTMLCanvasElement {
  const w = src.width
  const pad = Math.round(w * 0.012)
  const fs = Math.max(13, Math.round(w * 0.0105))
  const measure = document.createElement('canvas').getContext('2d')!
  measure.font = `${fs}px 'Malgun Gothic', sans-serif`
  const wrap = (text: string) => {
    const lines: string[] = []
    let line = ''
    for (const ch of text) {
      if (measure.measureText(line + ch).width > w - pad * 2) {
        lines.push(line)
        line = ch
      } else line += ch
    }
    if (line) lines.push(line)
    return lines
  }
  const lines = [summary, ...wrap(DISCLAIMER), ...wrap(`${SOURCE} · 계산 엔진 ${version} · ${new Date().toLocaleDateString('ko-KR')}`)]
  const lh = Math.round(fs * 1.45)
  const fh = pad * 2 + lines.length * lh
  const out = document.createElement('canvas')
  out.width = w
  out.height = src.height + fh
  const ctx = out.getContext('2d')!
  ctx.fillStyle = '#ffffff'
  ctx.fillRect(0, 0, out.width, out.height)
  ctx.drawImage(src, 0, 0)
  ctx.fillStyle = '#f4f6fa'
  ctx.fillRect(0, src.height, w, fh)
  ctx.textBaseline = 'top'
  lines.forEach((t, i) => {
    ctx.font = `${i === 0 ? 'bold ' : ''}${fs}px 'Malgun Gothic', sans-serif`
    ctx.fillStyle = i === 0 ? '#1f3864' : '#5b6475'
    ctx.fillText(t, pad, src.height + pad + i * lh)
  })
  return out
}

export function downloadBlob(blob: Blob, filename: string) {
  const url = URL.createObjectURL(blob)
  const a = document.createElement('a')
  a.href = url
  a.download = filename
  document.body.appendChild(a)
  a.click()
  a.remove()
  setTimeout(() => URL.revokeObjectURL(url), 1000)
}

export function safeName(s: string) {
  return (s.trim() || 'PLT-Rack').replace(/[\\/:*?"<>|\s]+/g, '_').slice(0, 60)
}

export function stamp(d = new Date()) {
  const p = (n: number) => String(n).padStart(2, '0')
  return `${d.getFullYear()}${p(d.getMonth() + 1)}${p(d.getDate())}`
}
