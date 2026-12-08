import { create } from 'zustand'
import { defaultScenario } from '../engine/defaults'
import type { Scenario } from '../engine/types'
import { decodeScenario, readHash } from '../io/share'

export interface Notice {
  kind: 'info' | 'warn' | 'error'
  text: string
}

interface ScenarioStore {
  scenario: Scenario
  notice: Notice | null
  /** 복사본을 고쳐서 바꾼다 */
  update: (fn: (draft: Scenario) => void) => void
  /** 링크·파일·저장소에서 불러온 설정으로 바꾼다 */
  load: (s: Scenario, notice?: Notice | null) => void
  setNotice: (n: Notice | null) => void
  reset: () => void
}

/** 주소에 #s= 공유 설정이 있으면 그걸로 시작 */
function initial(): { scenario: Scenario; notice: Notice | null } {
  if (typeof location === 'undefined') return { scenario: defaultScenario(), notice: null }
  const code = readHash(location.hash)
  if (!code) return { scenario: defaultScenario(), notice: null }
  try {
    const d = decodeScenario(code)
    const notes: string[] = ['공유 링크의 설정을 불러왔습니다.']
    if (d.calcChanged) notes.push(`링크를 만든 계산 엔진(${d.calcVersion || '알 수 없음'})과 지금 엔진이 달라 결과가 다를 수 있습니다.`)
    if (d.ignored.length) notes.push(`알 수 없는 항목 ${d.ignored.length}개는 무시했습니다.`)
    return { scenario: d.scenario, notice: { kind: d.calcChanged ? 'warn' : 'info', text: notes.join(' ') } }
  } catch (e) {
    return { scenario: defaultScenario(), notice: { kind: 'error', text: `공유 링크를 읽지 못해 기본값으로 시작합니다 (${(e as Error).message})` } }
  }
}

export const useScenario = create<ScenarioStore>((set) => ({
  ...initial(),
  update: (fn) =>
    set((st) => {
      const draft = structuredClone(st.scenario)
      fn(draft)
      return { scenario: draft }
    }),
  load: (s, notice = null) => set({ scenario: s, notice }),
  setNotice: (n) => set({ notice: n }),
  reset: () => set({ scenario: defaultScenario(), notice: null }),
}))
