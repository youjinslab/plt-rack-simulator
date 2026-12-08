import type { Scenario } from '../engine/types'
import { decodeEnvelope, diffFromDefaults, SCHEMA_VERSION } from './share'
import { CALC_VERSION } from '../engine/version'

const KEY = 'pltrack.scenarios'

export interface SavedItem {
  name: string
  savedAt: string
  v: number
  c: string
  d: Record<string, unknown>
}

type Store = Pick<Storage, 'getItem' | 'setItem'>

export function listSaved(st: Store): SavedItem[] {
  try {
    const raw = JSON.parse(st.getItem(KEY) ?? '[]')
    return Array.isArray(raw) ? raw.filter((x) => x && typeof x.name === 'string') : []
  } catch {
    return []
  }
}

/** 같은 이름이 있으면 덮어쓴다 */
export function saveScenario(st: Store, s: Scenario, now = new Date()): SavedItem[] {
  const name = s.name.trim() || '이름 없는 설정'
  const item: SavedItem = { name, savedAt: now.toISOString(), v: SCHEMA_VERSION, c: CALC_VERSION, d: diffFromDefaults({ ...s, name }) }
  const list = [item, ...listSaved(st).filter((x) => x.name !== name)]
  st.setItem(KEY, JSON.stringify(list))
  return list
}

export function loadSaved(st: Store, name: string) {
  const item = listSaved(st).find((x) => x.name === name)
  if (!item) throw new Error('저장된 설정을 찾지 못했습니다')
  return decodeEnvelope(item)
}

export function deleteSaved(st: Store, name: string): SavedItem[] {
  const list = listSaved(st).filter((x) => x.name !== name)
  st.setItem(KEY, JSON.stringify(list))
  return list
}
