import { expect, it } from 'vitest'
import { aphorisms, levels, solutions } from '../../src/catalog'
import { Engine } from '../../src/engine'
import { finalizeWin, newAttempt, PlayTimer, readSave, restart, settledMove, statsSummary } from '../../src/progress'

it('restores a versioned save with exact queues, tray fills, alignment and quote', () => {
  const engine = new Engine(levels[0])
  const starting = newAttempt(1, undefined, () => 0)
  const state = solutions[0].slice(0, 4).reduce((state, move) => engine.apply(move, state).state, starting.state)
  const saved = { ...starting, state, elapsedSeconds: 2.5 }
  expect(readSave(JSON.parse(JSON.stringify(saved)))).toEqual(saved)
  expect(saved.aphorismID).toBe(aphorisms[0].id)
  const next = newAttempt(1, saved, () => 0)
  expect(next.aphorismID).toBe(aphorisms[1].id)
  expect(() => readSave({ ...saved, version: 99 })).toThrow(/unsupported/)
  expect(() => readSave({ ...saved, state: { ...state, alignedLane: 99 } })).toThrow(/could not be read/)
  expect(() => readSave({ ...saved, result: 'won' })).toThrow(/could not be read/)
})

it('counts and times an interrupted win once and preserves statistics across attempts', () => {
  const engine = new Engine(levels[0])
  const starting = { ...newAttempt(1), elapsedSeconds: 12.5 }
  const won = solutions[0].reduce((state, move) => engine.apply(move, state).state, starting.state)
  const saved = readSave(settledMove(starting, won, engine))
  expect(saved.statistics.medium.wins).toBe(1)
  expect(saved.statistics.medium.timedWins).toBe(0)
  const finalized = finalizeWin(saved)
  expect(finalizeWin(readSave(finalized))).toEqual(finalized)
  const stats = restart(newAttempt(2, finalized)).statistics
  expect(statsSummary(stats.medium)).toEqual({ winPercentage: 50, averageSeconds: 12.5 })
})

it('tracks only foreground play and permits a final animation checkpoint', () => {
  const timer = new PlayTimer()
  expect(timer.update(true, 1000)).toBe(0)
  expect(timer.update(false, 2600)).toBe(1.6)
  expect(timer.update(true, 12_000)).toBe(0)
  expect(timer.update(true, 12_100)).toBe(.1)
  expect(timer.update(false, 12_850)).toBe(.75)
})
