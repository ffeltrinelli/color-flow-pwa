import { capacity, cells, colors, integerIn, isRecord, isTin, paintTotals, validateLevel } from './level'
import type { Color, Level, Tin } from './level'

export type Move = { take: { queue: number } } | { pour: { slot: number } }
export type Outcome = 'playing' | 'won' | 'lost'
export interface BoxState { row: number; filledUnits: number }
export interface State {
  boxes: BoxState[]
  queuePositions: number[]
  buckets: (Tin | null)[]
  alignedLane: number
}
export interface Fill {
  kind: 'fill'
  boxID: number
  entry: { row: number; column: number }
  fromUnits: number
  toUnits: number
}
export interface Fall { boxID: number; fromRow: number; toRow: number }
export type PourEvent = Fill | { kind: 'remove'; boxID: number } | { kind: 'fall'; falls: Fall[] }
interface Transition { state: State; events: PourEvent[] }

const targeting = {
  square: { start: (_lane: number) => 0, align: (_column: number) => 0, valid: (lane: unknown) => lane === 0 },
  circular: {
    start: (lane: number) => lane,
    align: (column: number) => column,
    valid: (lane: unknown, width: number) => integerIn(lane, 0, width - 1),
  },
}

export class Engine {
  private readonly indices: Map<number, number>
  private readonly targeting: typeof targeting.square | typeof targeting.circular

  constructor(readonly level: Level) {
    validateLevel(level)
    this.indices = new Map(level.boxes.map((box, index) => [box.id, index]))
    this.targeting = targeting[level.boardKind]
  }

  initial(): State {
    return {
      boxes: this.level.boxes.map(box => ({ row: box.row, filledUnits: 0 })),
      queuePositions: [0, 0, 0, 0],
      buckets: Array.from({ length: this.level.bucketSlots }, () => null),
      alignedLane: 0,
    }
  }

  front(queue: number, state: State): Tin | undefined {
    return this.level.paintQueues[queue]?.[state.queuePositions[queue]]
  }

  private receivingSlot(color: Color, state: State): number {
    const matching = state.buckets.findIndex(bucket => bucket?.color === color)
    return matching >= 0 ? matching : state.buckets.indexOf(null)
  }

  canTake(queue: number, state: State): boolean {
    const tin = this.front(queue, state)
    return !!tin && this.receivingSlot(tin.color, state) >= 0
  }

  canPour(slot: number, state: State): boolean {
    const tin = state.buckets[slot]
    return !!tin && !!this.target(tin.color, state)
  }

  legalMoves(state: State): Move[] {
    const takes: Move[] = this.level.paintQueues.flatMap((_, queue) =>
      this.canTake(queue, state) ? [{ take: { queue } }] : [])
    const pours: Move[] = state.buckets.flatMap((_, slot) =>
      this.canPour(slot, state) ? [{ pour: { slot } }] : [])
    return [...takes, ...pours]
  }

  outcome(state: State): Outcome {
    if (this.level.boxes.every((box, i) => state.boxes[i].filledUnits === capacity(box))) return 'won'
    if (state.buckets.some((_, slot) => this.canPour(slot, state))) return 'playing'
    if (!state.buckets.includes(null)) return 'lost'
    return this.level.paintQueues.some((_, queue) => this.canTake(queue, state)) ? 'playing' : 'lost'
  }

  apply(move: Move, state: State): Transition {
    if (this.outcome(state) !== 'playing') throw new Error('Attempt already ended')
    if ('take' in move) return { state: this.take(move.take.queue, state), events: [] }
    return this.pour(move.pour.slot, state)
  }

  private take(queue: number, state: State): State {
    const tin = this.front(queue, state)
    if (!tin) throw new Error('Queue is empty')
    const slot = this.receivingSlot(tin.color, state)
    if (slot < 0) throw new Error('No matching or free bucket')
    const buckets = state.buckets.slice()
    const queuePositions = state.queuePositions.slice()
    buckets[slot] = { color: tin.color, paintUnits: (buckets[slot]?.paintUnits ?? 0) + tin.paintUnits }
    queuePositions[queue]++
    return { ...state, buckets, queuePositions }
  }

  private pour(slot: number, state: State): Transition {
    const bucket = state.buckets[slot]
    if (!bucket || !this.canPour(slot, state)) throw new Error('Bucket cannot pour')
    let next = state
    let remaining = bucket.paintUnits
    const events: PourEvent[] = []
    while (remaining > 0) {
      const target = this.target(bucket.color, next)
      if (!target) break
      const { index, entry } = target
      const box = this.level.boxes[index]
      const fromUnits = next.boxes[index].filledUnits
      const used = Math.min(remaining, capacity(box) - fromUnits)
      const fill: Fill = { kind: 'fill', boxID: box.id, entry, fromUnits, toUnits: fromUnits + used }
      events.push(fill)
      next = this.present(fill, next)
      remaining -= used
      if (fill.toUnits === capacity(box)) {
        events.push({ kind: 'remove', boxID: box.id })
        next = this.settle(next, events)
      }
    }
    const buckets = next.buckets.slice()
    buckets[slot] = remaining ? { ...bucket, paintUnits: remaining } : null
    return { state: { ...next, buckets }, events }
  }

  present(event: PourEvent, state: State): State {
    if (event.kind === 'remove') return state
    const boxes = state.boxes.slice()
    if (event.kind === 'fall') {
      for (const fall of event.falls) {
        const index = this.indices.get(fall.boxID)!
        boxes[index] = { ...boxes[index], row: fall.toRow }
      }
      return { ...state, boxes }
    }
    const index = this.indices.get(event.boxID)!
    const box = this.level.boxes[index]
    // Canonical positions make removed trays irrelevant to solver state identity.
    boxes[index] = {
      row: event.toUnits === capacity(box) ? box.row : boxes[index].row,
      filledUnits: event.toUnits,
    }
    return { ...state, boxes, alignedLane: this.targeting.align(event.entry.column) }
  }

  private settle(state: State, events: PourEvent[]): State {
    let next = state
    for (let falls = this.falls(next); falls.length; falls = this.falls(next)) {
      const event: PourEvent = { kind: 'fall', falls }
      events.push(event)
      next = this.present(event, next)
    }
    return next
  }

  private occupancy(state: State): Int32Array {
    const grid = new Int32Array(this.level.width * this.level.height).fill(-1)
    this.level.boxes.forEach((box, index) => {
      const current = state.boxes[index]
      if (current.filledUnits >= capacity(box)) return
      for (const cell of cells(this.level.width, box, current.row)) grid[cell] = index
    })
    return grid
  }

  private target(color: Color, state: State) {
    const { width, height, boxes } = this.level
    const grid = this.occupancy(state)
    const start = this.targeting.start(state.alignedLane)
    for (let lane = 0; lane < width; lane++) {
      const column = (start + lane) % width
      for (let row = 0; row < height; row++) {
        const index = grid[row * width + column]
        if (index < 0) continue
        if (boxes[index].color === color) return { index, entry: { row, column } }
        break
      }
    }
  }

  private falls(state: State): Fall[] {
    const { width, height, boxes } = this.level
    const grid = this.occupancy(state)
    return boxes.flatMap((box, index) => {
      const { row, filledUnits } = state.boxes[index]
      const bottom = row + box.height
      if (filledUnits === capacity(box) || bottom >= height) return []
      for (let column = box.column; column < box.column + box.width; column++) {
        if (grid[bottom * width + column] !== -1) return []
      }
      return [{ boxID: box.id, fromRow: row, toRow: row + 1 }]
    })
  }

  validate(value: unknown): value is State {
    const { width, height, boxes, paintQueues, bucketSlots } = this.level
    if (!isRecord(value) || !this.targeting.valid(value.alignedLane, width)
        || !Array.isArray(value.boxes) || value.boxes.length !== boxes.length
        || !Array.isArray(value.queuePositions) || value.queuePositions.length !== paintQueues.length
        || !Array.isArray(value.buckets) || value.buckets.length !== bucketSlots) return false
    const state = value as unknown as State
    if (!state.queuePositions.every((pos, q) => integerIn(pos, 0, paintQueues[q].length))
        || !state.buckets.every(tin => tin === null || isTin(tin, width * height))
        || !this.validGeometry(state)) return false
    const buckets = state.buckets.filter(tin => tin !== null)
    if (new Set(buckets.map(tin => tin.color)).size !== buckets.length) return false
    const supply = paintTotals([...buckets, ...paintQueues.flatMap((queue, q) => queue.slice(state.queuePositions[q]))])
    const demand = paintTotals(boxes.map((box, i) => ({
      color: box.color, paintUnits: capacity(box) - state.boxes[i].filledUnits,
    })))
    return colors.every(color => supply[color] === demand[color]) && this.falls(state).length === 0
  }

  private validGeometry(state: State): boolean {
    const occupied = new Set<number>()
    return this.level.boxes.every((box, i) => {
      const current = state.boxes[i]
      if (!isRecord(current) || !integerIn(current.row, box.row, this.level.height - box.height)
          || !integerIn(current.filledUnits, 0, capacity(box))) return false
      if (current.filledUnits === capacity(box)) return current.row === box.row
      return cells(this.level.width, box, current.row).every(cell => {
        if (occupied.has(cell)) return false
        occupied.add(cell)
        return true
      })
    })
  }
}

// Explicit field order makes this stable across structured cloning and save encodings.
export function stateKey(state: State): string {
  return JSON.stringify([
    state.alignedLane, state.queuePositions, state.buckets.map(tin => tin && [tin.color, tin.paintUnits]),
    state.boxes.map(box => [box.row, box.filledUnits]),
  ])
}
