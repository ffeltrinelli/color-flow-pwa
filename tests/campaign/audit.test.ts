import { describe, expect, it } from 'vitest'
import { aphorisms, levels, solutions } from '../../src/catalog'
import { Engine } from '../../src/engine'
import type { Move, State } from '../../src/engine'
import type { Level } from '../../src/level'
import generation from './generation.json' with { type: 'json' }
import losing from './losing-branch.json' with { type: 'json' }
import traces from './native-traces.json' with { type: 'json' }

describe('native campaign audit', () => {
  it('preserves the catalog order and provenance', () => {
    expect(levels.map(level => level.id)).toEqual(Array.from({ length: 50 }, (_, i) => i + 1))
    expect(levels.slice(0, 3).map(level => level.boardKind)).toEqual(['circular', 'square', 'circular'])
    expect(new Set(aphorisms.map(quote => quote.id)).size).toBe(100)
    expect(aphorisms).toHaveLength(100)
    expect(solutions).toHaveLength(50)
    expect(Object.keys(losing)).toHaveLength(30)
    expect(generation.metrics.map(metric => metric.levelID)).toEqual(levels.map(level => level.id))
  })

  function replay(engine: Engine, path: Move[]) {
    let state = engine.initial()
    expect(engine.validate(state)).toBe(true)
    for (const move of path) {
      expect(engine.outcome(state)).toBe('playing')
      expect(engine.legalMoves(state)).toContainEqual(move)
      const next = engine.apply(move, state)
      expect(engine.validate(next.state)).toBe(true)
      if ('pour' in move) {
        const presented = next.events.reduce((current, event) => engine.present(event, current), state)
        expect(presented.boxes).toEqual(next.state.boxes)
        expect(presented.alignedLane).toBe(next.state.alignedLane)
      }
      state = next.state
    }
    return engine.outcome(state)
  }

  it.each(levels)('wins level $id with its authored solution', level => {
    expect(replay(new Engine(level), solutions[level.id - 1])).toBe('won')
  })

  it.each(Object.entries(losing))('loses level %s along its losing branch', (id, path) => {
    expect(replay(new Engine(levels[Number(id) - 1]), path)).toBe('lost')
  })

  it.each(traces)('matches Swift events and states for $name', trace => {
    const engine = new Engine(trace.level as Level)
    let state: State = trace.initial as State
    for (const [index, move] of (trace.moves as Move[]).entries()) {
      const result = engine.apply(move, state)
      expect(result.events).toEqual(trace.events[index])
      expect(result.state).toEqual(trace.states[index])
      state = result.state
    }
  })
})
