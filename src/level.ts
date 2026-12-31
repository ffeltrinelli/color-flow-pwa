export const colors = ['R', 'G', 'B', 'Y', 'P'] as const
export const difficulties = ['easy', 'medium', 'hard'] as const
export type Color = typeof colors[number]
export type Difficulty = typeof difficulties[number]
export type BoardKind = 'square' | 'circular'

export const colorNames: Record<Color, string> = {
  R: 'Red', G: 'Green', B: 'Blue', Y: 'Yellow', P: 'Purple',
}

export interface Tin { color: Color; paintUnits: number }
export interface Box {
  id: number
  row: number
  column: number
  width: number
  height: number
  color: Color
}
export interface Level {
  id: number
  boardKind: BoardKind
  difficulty: Difficulty
  bucketSlots: number
  width: number
  height: number
  boxes: Box[]
  paintQueues: Tin[][]
}

export function integerIn(value: unknown, min: number, max: number): value is number {
  return typeof value === 'number' && Number.isSafeInteger(value) && value >= min && value <= max
}

export function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value)
}

export function isTin(value: unknown, maxUnits: number): value is Tin {
  return isRecord(value) && colors.some(color => color === value.color)
    && integerIn(value.paintUnits, 1, maxUnits)
}

export const capacity = (box: Box) => box.width * box.height

export function cells(width: number, box: Box, top: number): number[] {
  return Array.from({ length: capacity(box) }, (_, index) =>
    (top + Math.floor(index / box.width)) * width + box.column + index % box.width)
}

export function paintTotals(tins: Tin[]): Record<Color, number> {
  const totals = { R: 0, G: 0, B: 0, Y: 0, P: 0 }
  for (const tin of tins) totals[tin.color] += tin.paintUnits
  return totals
}

export function validateLevel(level: Level): void {
  const { width, height, boxes, paintQueues } = level
  const area = width * height
  const fail = (reason: string): never => { throw new Error(`Level ${level.id}: ${reason}`) }
  if (!integerIn(level.id, 1, Infinity) || !integerIn(width, 1, Infinity)
      || !integerIn(height, 1, Infinity) || !Number.isSafeInteger(area)) fail('invalid grid')
  if (!['square', 'circular'].includes(level.boardKind) || !difficulties.includes(level.difficulty)) fail('invalid metadata')
  if (!integerIn(level.bucketSlots, 1, 3) || paintQueues.length !== 4) fail('invalid control counts')
  const ids = new Set<number>()
  const occupied = new Set<number>()
  for (const box of boxes) {
    if (!integerIn(box.id, 1, Infinity) || ids.has(box.id)) fail('invalid tray ID')
    ids.add(box.id)
    if (!colors.includes(box.color) || !integerIn(box.width, 1, 3) || !integerIn(box.height, 1, 3)
        || !integerIn(box.row, 0, height - box.height)
        || !integerIn(box.column, 0, width - box.width)) fail('invalid tray')
    for (const cell of cells(width, box, box.row)) {
      if (occupied.has(cell)) fail('overlapping trays')
      occupied.add(cell)
    }
  }
  if (occupied.size !== area) fail('incomplete grid')
  const tins = paintQueues.flat()
  if (!tins.every(tin => isTin(tin, area))) fail('invalid tin')
  const required = paintTotals(boxes.map(box => ({ color: box.color, paintUnits: capacity(box) })))
  const supplied = paintTotals(tins)
  if (colors.some(color => required[color] !== supplied[color])) fail('paint mismatch')
}
