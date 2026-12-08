import { Component, useEffect, useLayoutEffect, useMemo, useRef, type ReactNode } from 'react'
import { Canvas, useThree } from '@react-three/fiber'
import { Line, OrbitControls } from '@react-three/drei'
import * as THREE from 'three'
import { registerCapture3D } from '../io/capture'
import { loadHeightOf, type Rect, type Result, type Scenario } from '../engine/types'

/** 이 수를 넘으면 단순화: 파렛트 → 줄 덩어리, 칸이 많으면 랙 프레임 생략 */
const MAX_PALLET_INSTANCES = 40000
const MAX_FRAME_BAYS = 6000

export type View3D = 'iso' | 'top' | 'front'
type View = View3D

/** 상자 목록: [cx, cy, cz, sx, sy, sz] × n (m 단위) */
function Boxes({ data, color, opacity = 1 }: { data: number[]; color: string; opacity?: number }) {
  const ref = useRef<THREE.InstancedMesh>(null)
  const invalidate = useThree((st) => st.invalidate)
  const count = data.length / 6
  useLayoutEffect(() => {
    const m = ref.current
    if (!m) return
    const o = new THREE.Object3D()
    for (let i = 0; i < count; i++) {
      const j = i * 6
      o.position.set(data[j], data[j + 1], data[j + 2])
      o.scale.set(data[j + 3], data[j + 4], data[j + 5])
      o.updateMatrix()
      m.setMatrixAt(i, o.matrix)
    }
    m.instanceMatrix.needsUpdate = true
    invalidate() // frameloop="demand" 라 개수가 같으면 다시 그리지 않으므로 직접 요청
  }, [data, count, invalidate])
  if (!count) return null
  return (
    <instancedMesh key={count} ref={ref} args={[undefined, undefined, count]} frustumCulled={false} castShadow={false}>
      <boxGeometry args={[1, 1, 1]} />
      <meshStandardMaterial color={color} transparent={opacity < 1} opacity={opacity} />
    </instancedMesh>
  )
}

/** 바닥에 까는 얇은 판 */
function Pads({ rects, color, y, opacity = 1 }: { rects: Rect[]; color: string; y: number; opacity?: number }) {
  const data = useMemo(() => {
    const d: number[] = []
    for (const r of rects) d.push((r.x0 + r.x1) / 2000, y, (r.z0 + r.z1) / 2000, (r.x1 - r.x0) / 1000, 0.004, (r.z1 - r.z0) / 1000)
    return d
  }, [rects, y])
  return <Boxes data={data} color={color} opacity={opacity} />
}

function buildScene(r: Result, s: Scenario) {
  const g = r.geometry
  const pitch = r.levelPitchMm / 1000
  const pH = s.pallet.palletHeightMm / 1000
  const lH = loadHeightOf(s.pallet) / 1000
  const levels = r.levels
  const wood: number[] = []
  const cargo: number[] = []
  const rowBlocks: number[] = []
  const simplified = g.slots.length * levels > MAX_PALLET_INSTANCES
  if (!simplified) {
    for (const sl of g.slots) {
      const cx = (sl.x0 + sl.x1) / 2000
      const cz = (sl.z0 + sl.z1) / 2000
      const sx = (sl.x1 - sl.x0) / 1000
      const sz = (sl.z1 - sl.z0) / 1000
      for (let i = 0; i < levels; i++) {
        const y0 = i * pitch
        wood.push(cx, y0 + pH / 2, cz, sx, pH, sz)
        cargo.push(cx, y0 + pH + (lH - pH) / 2, cz, sx * 0.94, Math.max(0.01, lH - pH), sz * 0.94)
      }
    }
  } else {
    const h = Math.max(0.01, (levels - 1) * pitch + lH)
    for (const rw of g.rows) rowBlocks.push((rw.x0 + rw.x1) / 2000, h / 2, (rw.z0 + rw.z1) / 2000, (rw.x1 - rw.x0) / 1000, h, (rw.z1 - rw.z0) / 1000)
  }

  // 랙 프레임: 칸 모서리마다 업라이트, 단마다 앞뒤 로드빔
  const uprights: number[] = []
  const beams: number[] = []
  const frames = g.bays.length <= MAX_FRAME_BAYS
  if (frames) {
    const rackH = s.rack.heightMm / 1000
    const beamH = s.rack.beamHeightMm / 1000
    const up = Math.max(0.05, s.rack.uprightMm / 1000)
    const seen = new Set<string>()
    const alongZ = r.orientation === 'alongL' // 칸 폭이 z 방향
    for (const b of g.bays) {
      const corners: [number, number][] = [
        [b.x0, b.z0],
        [b.x1, b.z0],
        [b.x0, b.z1],
        [b.x1, b.z1],
      ]
      for (const [x, z] of corners) {
        const k = Math.round(x) + ':' + Math.round(z)
        if (seen.has(k)) continue
        seen.add(k)
        uprights.push(x / 1000, rackH / 2, z / 1000, up, rackH, up)
      }
      for (let i = 1; i < levels; i++) {
        const y = i * pitch - beamH / 2
        if (alongZ) {
          for (const x of [b.x0, b.x1]) beams.push(x / 1000, y, (b.z0 + b.z1) / 2000, 0.05, beamH, (b.z1 - b.z0) / 1000)
        } else {
          for (const z of [b.z0, b.z1]) beams.push((b.x0 + b.x1) / 2000, y, z / 1000, (b.x1 - b.x0) / 1000, beamH, 0.05)
        }
      }
    }
  }

  const colH = s.warehouse.heightMm / 1000
  const columns: number[] = []
  for (const c of g.columns) columns.push((c.x0 + c.x1) / 2000, colH / 2, (c.z0 + c.z1) / 2000, (c.x1 - c.x0) / 1000, colH, (c.z1 - c.z0) / 1000)
  return { wood, cargo, rowBlocks, uprights, beams, columns, simplified, frames }
}

function CameraRig({ view, w, l, h }: { view: View; w: number; l: number; h: number }) {
  const camera = useThree((st) => st.camera)
  const controls = useThree((st) => st.controls) as unknown as { target: THREE.Vector3; update: () => void } | null
  const aspect = useThree((st) => st.size.width / Math.max(1, st.size.height))
  useLayoutEffect(() => {
    const cx = w / 2
    const cz = l / 2
    // 그림 영역이 세로로 길면(패널 사이 좁은 영역) 더 멀리서 봐야 건물이 다 들어온다
    const d = Math.max(w, l) * Math.max(1, 1.45 / aspect)
    if (view === 'top') camera.position.set(cx, d * 1.5, cz + 0.001)
    else if (view === 'front') camera.position.set(cx - d * 1.15, h * 1.4, cz)
    else camera.position.set(cx - d * 0.78, d * 0.72, cz - d * 0.58)
    camera.lookAt(cx, 0, cz)
    if (controls) {
      controls.target.set(cx, 0, cz)
      controls.update()
    }
  }, [view, w, l, h, camera, controls, aspect])
  return null
}

/** PNG 내보내기용: 다시 그린 직후 같은 틱에서 복사 (WebGL 버퍼는 그린 뒤 비워짐) */
function CaptureRegister() {
  const gl = useThree((st) => st.gl)
  const scene = useThree((st) => st.scene)
  const camera = useThree((st) => st.camera)
  useEffect(() => {
    registerCapture3D(() => {
      gl.render(scene, camera)
      const src = gl.domElement
      const c = document.createElement('canvas')
      c.width = src.width
      c.height = src.height
      c.getContext('2d')!.drawImage(src, 0, 0)
      return c
    })
    return () => registerCapture3D(null)
  }, [gl, scene, camera])
  return null
}

class GLBoundary extends Component<{ children: ReactNode }, { failed: boolean }> {
  state = { failed: false }
  static getDerivedStateFromError() {
    return { failed: true }
  }
  render() {
    return this.state.failed ? <div className="gl-fail">이 브라우저에서 3D(WebGL)를 표시할 수 없습니다. 2D 평면도를 이용해 주세요.</div> : this.props.children
  }
}

function webglAvailable(): boolean {
  try {
    const c = document.createElement('canvas')
    return !!(c.getContext('webgl2') || c.getContext('webgl'))
  } catch {
    return false
  }
}

export default function Scene3D({ r, s, view }: { r: Result; s: Scenario; view: View3D }) {
  const scene = useMemo(() => buildScene(r, s), [r, s])
  const g = r.geometry
  const w = g.building.w / 1000
  const l = g.building.l / 1000
  const h = s.warehouse.heightMm / 1000
  const outline = useMemo(
    () =>
      [
        [0, 0.02, 0],
        [w, 0.02, 0],
        [w, 0.02, l],
        [0, 0.02, l],
        [0, 0.02, 0],
      ] as [number, number, number][],
    [w, l],
  )
  if (!webglAvailable()) return <div className="gl-fail">이 브라우저에서 3D(WebGL)를 표시할 수 없습니다. 2D 평면도를 이용해 주세요.</div>

  return (
    <div className="scene3d">
      <GLBoundary>
        <Canvas frameloop="demand" dpr={[1, 2]} camera={{ fov: 40, near: 0.1, far: 5000 }} gl={{ antialias: true, alpha: true }}>
          
          <ambientLight intensity={0.75} />
          <directionalLight position={[w * 0.3 - 50, 120, -60]} intensity={1.1} />
          <hemisphereLight args={['#ffffff', '#b8c0cc', 0.35]} />
          <Pads rects={[{ x0: 0, x1: g.building.w, z0: 0, z1: g.building.l }]} color="#fbfbfc" y={0} />
          <Pads rects={g.zones.filter((z) => z.kind === 'floor')} color="#cdebb5" y={0.004} />
          <Pads rects={g.aisles} color="#fff1bf" y={0.005} />
          <Pads rects={g.crossAisles} color="#ffe08a" y={0.006} />
          <Pads rects={g.removedBays} color="#e2584b" y={0.008} />
          <Pads rects={g.blockedBays} color="#ff9f1a" y={0.008} />
          <Line points={outline} color="#1d2433" lineWidth={1.5} />
          <Boxes data={scene.wood} color="#b98552" />
          <Boxes data={scene.cargo} color="#d9c39a" />
          <Boxes data={scene.rowBlocks} color="#d9c39a" opacity={0.85} />
          <Boxes data={scene.uprights} color="#2f5597" />
          <Boxes data={scene.beams} color="#e07a1f" />
          <Boxes data={scene.columns} color="#59606c" />
          <OrbitControls makeDefault enableDamping={false} maxPolarAngle={Math.PI / 2 - 0.02} />
          <CameraRig view={view} w={w} l={l} h={h} />
          <CaptureRegister />
        </Canvas>
      </GLBoundary>
      {(scene.simplified || !scene.frames) && (
        <div className="scene-note">
          규모가 커서 {scene.simplified ? '파렛트를 줄 덩어리로' : ''}
          {scene.simplified && !scene.frames ? ', ' : ''}
          {!scene.frames ? '랙 프레임을 생략해' : ''} 표시했습니다
        </div>
      )}
    </div>
  )
}
