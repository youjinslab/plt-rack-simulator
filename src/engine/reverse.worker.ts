import { reverseSearch } from './reverse'
import type { Scenario } from './types'

// 역산은 반복 계산이 많아 화면이 멈추지 않도록 별도 스레드에서 돌린다
self.onmessage = (e: MessageEvent<{ id: number; scenario: Scenario }>) => {
  const { id, scenario } = e.data
  self.postMessage({ id, result: reverseSearch(scenario) })
}
