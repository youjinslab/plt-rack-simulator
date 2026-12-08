import { useEffect, useRef, useState } from 'react'
import type { ReverseResult } from './engine/reverse'
import type { Scenario } from './engine/types'

export type ReverseState = { status: 'idle' } | { status: 'running' } | { status: 'done'; result: ReverseResult }

const makeWorker = () => new Worker(new URL('./engine/reverse.worker.ts', import.meta.url), { type: 'module' })

/**
 * 역산을 Web Worker 에서 돌린다. 입력이 바뀌면 0.15초 기다렸다 시작하고,
 * 이전 계산이 아직 돌고 있으면 그 Worker 를 끝내고 새로 만든다(취소).
 */
export function useReverse(scenario: Scenario | null): ReverseState {
  const [state, setState] = useState<ReverseState>({ status: 'idle' })
  const worker = useRef<Worker | null>(null)
  const busy = useRef(false)
  const seq = useRef(0)

  useEffect(() => () => worker.current?.terminate(), [])

  useEffect(() => {
    if (!scenario) {
      setState({ status: 'idle' })
      return
    }
    const id = ++seq.current
    setState({ status: 'running' })
    const t = setTimeout(() => {
      if (busy.current && worker.current) {
        worker.current.terminate()
        worker.current = null
      }
      if (!worker.current) {
        worker.current = makeWorker()
      }
      const w = worker.current
      w.onmessage = (e: MessageEvent<{ id: number; result: ReverseResult }>) => {
        busy.current = false
        if (e.data.id === seq.current) setState({ status: 'done', result: e.data.result })
      }
      busy.current = true
      w.postMessage({ id, scenario })
    }, 150)
    return () => clearTimeout(t)
  }, [scenario])

  return state
}
