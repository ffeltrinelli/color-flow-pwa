import { Engine } from './engine'
import type { Move, State } from './engine'
import { hint } from './hints'
import type { Level } from './level'

export interface HintRequest { level: Level; state: State; solution: Move[] }

self.addEventListener('message', ({ data }: MessageEvent<HintRequest>) => {
  const deadline = performance.now() + 10_000
  const result = hint(new Engine(data.level), data.state, {
    solution: data.solution,
    stopped: () => performance.now() >= deadline,
  })
  self.postMessage(result)
})
