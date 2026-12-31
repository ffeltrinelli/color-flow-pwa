import { describe, expect, it } from 'vitest'
import { Engine } from '../../src/engine'
import type { Move, State } from '../../src/engine'
import { counterclockwiseRotation, fillRadius, sector } from '../../src/geometry'
import { hint } from '../../src/hints'
import { requestHint } from '../../src/hint-client'
import type { BoardKind, Color, Level, Tin } from '../../src/level'

const tin = (color: Color, paintUnits: number): Tin => ({ color, paintUnits })
const take = (queue: number): Move => ({ take: { queue } })
const pour = (slot: number): Move => ({ pour: { slot } })

function grid(rows: string[], paintQueues: Tin[][], bucketSlots = 3, boardKind: BoardKind = 'square'): Level {
  const width = rows[0].length
  return {
    id: 1, difficulty: 'easy', width, height: rows.length, boardKind, bucketSlots, paintQueues,
    boxes: rows.flatMap((row, y) => Array.from(row, (color, x) => (
      { id: y * width + x + 1, row: y, column: x, width: 1, height: 1, color: color as Color }))),
  }
}

function replay(engine: Engine, moves: Move[], initial = engine.initial()): State {
  return moves.reduce((state, move) => {
    const next = engine.apply(move, state).state
    expect(engine.validate(next)).toBe(true)
    return next
  }, initial)
}

describe('rules', () => {
  it('recharges a matching bucket with full slots and reopens blocked paint after another pour', () => {
    const engine = new Engine(grid(['RB', 'BR'], [[tin('R', 1)], [tin('B', 2)], [tin('R', 1)], []], 2))
    const loaded = replay(engine, [take(0), take(1), take(2)])
    expect(loaded.buckets).toEqual([tin('R', 2), tin('B', 2)])
    const red = replay(engine, [pour(0)], loaded)
    expect(red.buckets[0]).toEqual(tin('R', 1))
    expect(engine.canPour(0, red)).toBe(false)
    expect(() => engine.apply(pour(0), red)).toThrow()
    const blue = replay(engine, [pour(1)], red)
    expect(engine.canPour(0, blue)).toBe(true)
    expect(engine.outcome(replay(engine, [pour(0)], blue))).toBe('won')
  })

  it('loses with a full blocked slot even when a recharge would be possible', () => {
    const engine = new Engine(grid(['B', 'R', 'R'], [[tin('R', 1), tin('R', 1)], [tin('B', 1)], [], []], 1))
    const blocked = replay(engine, [take(0)])
    expect(engine.canTake(0, blocked)).toBe(true)
    expect(engine.outcome(blocked)).toBe('lost')
    expect(() => engine.apply(take(0), blocked)).toThrow()
  })

  it('exposes a wide tray through one clear column and lets it rest on partial support', () => {
    const level = grid(['BRR', 'GBB'], [[tin('R', 2)], [tin('B', 3)], [tin('G', 1)], []])
    level.boxes[1].width = 2
    level.boxes.splice(2, 1)
    const engine = new Engine(level)
    const state = replay(engine, [take(0)])
    const result = engine.apply(pour(0), state)
    expect(result.events[0]).toMatchObject({ kind: 'fill', entry: { column: 1 } })
    expect(engine.validate(result.state)).toBe(true)
    const rotated = new Engine({ ...level, boardKind: 'circular' })
    const aligned = { ...state, alignedLane: 2 }
    expect(rotated.apply(pour(0), aligned).events[0]).toMatchObject({ entry: { column: 2 } })
    expect(rotated.validate({ ...aligned, alignedLane: 3 })).toBe(false)
  })

  it('rejects invalid snapshots and tray geometry', () => {
    const level = grid(['RB', 'BR'], [[tin('R', 2)], [tin('B', 2)], [], []])
    const engine = new Engine(level)
    const state = engine.initial()
    expect(engine.validate({ ...state, buckets: [tin('R', 1), tin('R', 1), null] })).toBe(false)
    expect(engine.validate({ ...state, queuePositions: [1, 0, 0, 0] })).toBe(false)
    expect(engine.validate({ ...state, boxes: [{ row: 0, filledUnits: 1 }, ...state.boxes.slice(1)] })).toBe(false)
    expect(() => new Engine({ ...level, boxes: [...level.boxes, level.boxes[0]] })).toThrow()
    expect(() => new Engine({ ...level, paintQueues: [[], [], [], []] })).toThrow()
  })

  it('uses paint area for circular fill and rotates counterclockwise across wraparound', () => {
    const box = grid(['RR'], [[tin('R', 2)], [], [], []]).boxes[0]
    const before = sector(box, 0, 2, 3, 3)
    const after = sector(box, 1, 2, 3, 3)
    expect(after.inner).toBeLessThan(before.inner)
    for (const { inner, outer } of [before, after]) {
      const fill = fillRadius(inner, outer, 0.25)
      expect((fill ** 2 - inner ** 2) / (outer ** 2 - inner ** 2)).toBeCloseTo(0.25)
    }
    expect(counterclockwiseRotation(-270, 0, 4)).toBe(-360)
    expect(counterclockwiseRotation(-360, 1, 4)).toBe(-450)
  })
})

describe('hints', () => {
  const level = grid(['RB'], [[tin('R', 1)], [tin('B', 1)], [], []], 2, 'circular')
  const engine = new Engine(level)
  const solution = [take(0), pour(0), take(1), pour(0)]

  it('only uses a verified solution for the exact state and searches off path', () => {
    const initial = engine.initial()
    expect(hint(engine, initial, { solution, limit: 0 }).kind).toBe('steps')
    expect(hint(engine, initial, { solution: solution.slice(0, 3), limit: 0 }).kind).toBe('inconclusive')
    const offPath = { ...initial, alignedLane: 1 }
    expect(hint(engine, offPath, { solution, limit: 0 }).kind).toBe('inconclusive')
    const result = hint(engine, offPath, { solution })
    expect(result.kind).toBe('steps')
    if (result.kind === 'steps') {
      expect(engine.outcome(replay(engine, result.steps.map(step => step.move), offPath))).toBe('won')
    }
  })

  it('distinguishes a dead end, a search limit and cancellation', () => {
    const deadEnd = new Engine(grid(['B', 'R'], [[tin('R', 1), tin('B', 1)], [], [], []], 1))
    expect(hint(deadEnd, deadEnd.initial()).kind).toBe('unwinnable')
    expect(hint(engine, engine.initial(), { limit: 0 }).kind).toBe('inconclusive')
    expect(hint(engine, engine.initial(), { solution, stopped: () => true }).kind).toBe('inconclusive')
  })

  it('terminates a cancelled worker and drops any late messages', () => {
    const received: string[] = []
    let terminated = 0
    const worker = { postMessage() {}, terminate() { terminated++ }, onmessage: (_event: unknown) => {} }
    const cancel = requestHint({ level, state: engine.initial(), solution },
      result => received.push(result.kind), () => worker as unknown as Worker)
    cancel()
    worker.onmessage({ data: { kind: 'unwinnable' } })
    expect(terminated).toBe(1)
    expect(received).toEqual([])
  })
})
