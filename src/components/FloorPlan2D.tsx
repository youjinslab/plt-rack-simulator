import type { SVGProps } from 'react'
import type { Rect, Result } from '../engine/types'
import { m1 } from './format'

/** 도형이 너무 많으면 입력할 때마다 느려지므로 단계적으로 생략한다: 파렛트 → 칸 → 줄 띠만 */
const MAX_SLOTS_DRAWN = 6000
const MAX_BAYS_DRAWN = 3000

/**
 * 위에서 본 평면도. 화면 가로 = 창고 세로 L(z), 화면 세로 = 창고 가로 W(x).
 * 좌표는 mm 그대로 viewBox 에 넣고 선 굵기는 화면 픽셀로 고정한다.
 */
/** extent 를 주면 그 크기(mm)를 기준으로 그려 여러 평면도의 축척을 맞춘다 */
export function FloorPlan2D({ r, extent }: { r: Result; extent?: { w: number; l: number } }) {
  const g = r.geometry
  const W = g.building.w
  const L = g.building.l
  const VW = Math.max(W, extent?.w ?? 0)
  const VL = Math.max(L, extent?.l ?? 0)
  const pad = Math.max(VW, VL) * 0.08
  const fs = Math.max(VW, VL) * 0.018
  const R = (rc: Rect, props: SVGProps<SVGRectElement>, key?: number | string) => (
    <rect key={key} x={rc.z0} y={rc.x0} width={rc.z1 - rc.z0} height={rc.x1 - rc.x0} vectorEffect="non-scaling-stroke" {...props} />
  )
  const drawSlots = g.slots.length <= MAX_SLOTS_DRAWN
  const drawBays = g.bays.length <= MAX_BAYS_DRAWN
  const firstAisle = g.aisles[0]

  return (
    <div className="plan">
      <svg viewBox={`${-pad} ${-pad} ${VL + pad * 2} ${VW + pad * 2}`} preserveAspectRatio="xMidYMid meet" role="img" aria-label="창고 평면도">
        <defs>
          <pattern id="hatch" width={fs} height={fs} patternUnits="userSpaceOnUse" patternTransform="rotate(45)">
            <rect width={fs} height={fs} fill="#eceff3" />
            <line x1="0" y1="0" x2="0" y2={fs} stroke="#b8c0cc" strokeWidth={fs * 0.15} />
          </pattern>
        </defs>
        {R({ x0: 0, x1: W, z0: 0, z1: L }, { fill: '#ffffff', stroke: '#1d2433', strokeWidth: 2 })}
        {g.zones.map((z, i) => R(z, { fill: '#dff3d0', stroke: 'none' }, 'z' + i))}
        {g.aisles.map((a, i) => R(a, { fill: '#fff6d6', stroke: 'none' }, 'a' + i))}
        {g.crossAisles.map((a, i) => R(a, { fill: '#ffe9a8', stroke: 'none' }, 'x' + i))}
        {drawBays
          ? g.bays.map((b, i) => R(b, { fill: '#d6e0f0', stroke: '#1F3864', strokeWidth: 0.4 }, 'b' + i))
          : g.rows.map((rw, i) => R(rw, { fill: '#d6e0f0', stroke: '#1F3864', strokeWidth: 0.4 }, 'r' + i))}
        {drawSlots && g.slots.map((s, i) => R(s, { fill: '#c08a55', stroke: 'none', opacity: 0.85 }, 's' + i))}
        {g.removedBays.map((b, i) => R(b, { fill: '#f3c1bb', stroke: '#b42318', strokeWidth: 0.6 }, 'rm' + i))}
        {g.blockedBays.map((b, i) => R(b, { fill: '#ffb547', stroke: '#9a6700', strokeWidth: 0.6, opacity: 0.85 }, 'bl' + i))}
        {g.columns.map((c, i) => R(c, { fill: '#1d2433', stroke: 'none' }, 'c' + i))}
        {R(g.rackZone, { fill: 'none', stroke: '#1F3864', strokeWidth: 1.2, strokeDasharray: '6 4' })}

        {/* 치수선 */}
        <Dim x1={0} y1={-pad * 0.45} x2={L} y2={-pad * 0.45} label={`세로 L ${m1(L)} m`} fs={fs} />
        <Dim x1={-pad * 0.45} y1={0} x2={-pad * 0.45} y2={W} label={`가로 W ${m1(W)} m`} fs={fs} vertical />
        <Dim
          x1={g.rackZone.z0}
          y1={W + pad * 0.45}
          x2={g.rackZone.z1}
          y2={W + pad * 0.45}
          label={`랙 구역 ${m1(g.rackZone.z1 - g.rackZone.z0)} m`}
          fs={fs}
        />
        <Dim
          x1={L + pad * 0.45}
          y1={g.rackZone.x0}
          x2={L + pad * 0.45}
          y2={g.rackZone.x1}
          label={`랙 구역 ${m1(g.rackZone.x1 - g.rackZone.x0)} m`}
          fs={fs}
          vertical
        />
        {firstAisle && (
          <text x={(firstAisle.z0 + firstAisle.z1) / 2} y={(firstAisle.x0 + firstAisle.x1) / 2} fontSize={fs * 0.8} textAnchor="middle" dominantBaseline="middle" fill="#7a5d00">
            통로 {Math.round(Math.min(firstAisle.x1 - firstAisle.x0, firstAisle.z1 - firstAisle.z0)).toLocaleString()}mm
          </text>
        )}
      </svg>
      <div className="legend">
        <span><i style={{ background: '#d6e0f0', borderColor: '#1F3864' }} />랙 칸</span>
        {drawSlots && <span><i style={{ background: '#c08a55' }} />파렛트 자리</span>}
        <span><i style={{ background: '#fff6d6' }} />통로</span>
        {g.crossAisles.length > 0 && <span><i style={{ background: '#ffe9a8' }} />{r.endAisleMm > 0 ? '끝·교행 통로' : '교행 통로'}</span>}
        {g.columns.length > 0 && <span><i style={{ background: '#1d2433' }} />기둥</span>}
        {g.removedBays.length > 0 && <span><i style={{ background: '#f3c1bb', borderColor: '#b42318' }} />기둥으로 뺀 칸</span>}
        {g.blockedBays.length > 0 && <span><i style={{ background: '#ffb547' }} />통로 기둥 접근 제한</span>}
        <span><i style={{ background: '#dff3d0' }} />평치</span>
        {!drawSlots && <span className="muted">규모가 커서 {drawBays ? '파렛트' : '칸·파렛트'} 표시는 생략했습니다 ·</span>}
        <span className="muted">평치 위치는 면적 비율을 보여주는 가정이며 실제 배치가 아닙니다</span>
      </div>
    </div>
  )
}

function Dim({ x1, y1, x2, y2, label, fs, vertical }: { x1: number; y1: number; x2: number; y2: number; label: string; fs: number; vertical?: boolean }) {
  const mx = (x1 + x2) / 2
  const my = (y1 + y2) / 2
  const t = fs * 0.35
  return (
    <g stroke="#5b6475" fill="#5b6475">
      <line x1={x1} y1={y1} x2={x2} y2={y2} vectorEffect="non-scaling-stroke" strokeWidth={1} />
      {vertical ? (
        <>
          <line x1={x1 - t} y1={y1} x2={x1 + t} y2={y1} vectorEffect="non-scaling-stroke" />
          <line x1={x2 - t} y1={y2} x2={x2 + t} y2={y2} vectorEffect="non-scaling-stroke" />
        </>
      ) : (
        <>
          <line x1={x1} y1={y1 - t} x2={x1} y2={y1 + t} vectorEffect="non-scaling-stroke" />
          <line x1={x2} y1={y2 - t} x2={x2} y2={y2 + t} vectorEffect="non-scaling-stroke" />
        </>
      )}
      <text
        x={mx}
        y={my}
        fontSize={fs}
        stroke="none"
        textAnchor="middle"
        dominantBaseline={vertical ? 'middle' : 'auto'}
        dy={vertical ? 0 : -t}
        transform={vertical ? `rotate(-90 ${mx} ${my}) translate(0 ${-t * 1.6})` : undefined}
      >
        {label}
      </text>
    </g>
  )
}
