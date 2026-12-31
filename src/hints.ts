import { Engine, stateKey } from './engine'
import type { Move, State } from './engine'
import type { Tin } from './level'

export interface HintStep { move: Move; target: Tin }
export type HintResult =
  | { kind: 'steps'; steps: HintStep[] }
  | { kind: 'unwinnable' | 'inconclusive' }

interface SearchOptions {
  solution?: Move[]
  limit?: number
  stopped?: () => boolean
}

export function hint(engine: Engine, state: State, options: SearchOptions = {}): HintResult {
  const { solution, limit = 250_000, stopped = () => false } = options
  const known = solution && verifiedContinuation(engine, state, solution, stopped)
  const result = known ?? search(engine, state, limit, stopped)
  if (typeof result === 'string') return { kind: result }
  let preview = state
  const steps = result.slice(0, 5).map(move => {
    const target = 'take' in move
      ? engine.front(move.take.queue, preview)! : preview.buckets[move.pour.slot]!
    preview = engine.apply(move, preview).state
    return { move, target }
  })
  return { kind: 'steps', steps }
}

function verifiedContinuation(engine: Engine, state: State, path: Move[], stopped: () => boolean) {
  const key = stateKey(state)
  let current = engine.initial()
  let match = stateKey(current) === key ? 0 : -1
  try {
    for (const [index, move] of path.entries()) {
      if (stopped()) return
      current = engine.apply(move, current).state
      if (stateKey(current) === key) match = index + 1
    }
  } catch {
    return
  }
  if (match >= 0 && !stopped() && engine.outcome(current) === 'won') return path.slice(match)
}

function search(engine: Engine, initial: State, limit: number, stopped: () => boolean) {
  const visited = new Set<string>()
  const path: Move[] = []
  function visit(state: State): 'solved' | 'unwinnable' | 'inconclusive' {
    if (stopped()) return 'inconclusive'
    const outcome = engine.outcome(state)
    if (outcome === 'won') return 'solved'
    const key = stateKey(state)
    if (visited.has(key)) return 'unwinnable'
    if (visited.size >= limit) return 'inconclusive'
    visited.add(key)
    if (outcome === 'lost') return 'unwinnable'
    const moves = engine.legalMoves(state)
    for (const move of [...moves.filter(move => 'pour' in move), ...moves.filter(move => 'take' in move)]) {
      path.push(move)
      const result = visit(engine.apply(move, state).state)
      if (result !== 'unwinnable') return result
      path.pop()
    }
    return 'unwinnable'
  }
  const result = visit(initial)
  return result === 'solved' ? path : result
}
