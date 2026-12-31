import { aphorisms, chooseAphorism, levels } from './catalog'
import { Engine } from './engine'
import type { State } from './engine'
import { difficulties, integerIn, isRecord } from './level'
import type { Difficulty } from './level'

export const saveVersion = 1
export type AttemptResult = 'won' | 'lost' | 'restart'
export interface DifficultyStats {
  wins: number
  losses: number
  restarts: number
  timedWins: number
  winningSeconds: number
}
export type Statistics = Record<Difficulty, DifficultyStats>
export interface Save {
  version: typeof saveVersion
  revision: number
  levelID: number
  state: State
  aphorismID: string
  elapsedSeconds: number
  result: Exclude<AttemptResult, 'restart'> | null
  winningTimeFinalized: boolean
  statistics: Statistics
}

const noStats = (): DifficultyStats => ({ wins: 0, losses: 0, restarts: 0, timedWins: 0, winningSeconds: 0 })
export const emptyStatistics = (): Statistics => ({ easy: noStats(), medium: noStats(), hard: noStats() })

export function newAttempt(levelID: number, previous?: Save, random = Math.random): Save {
  return {
    version: saveVersion,
    revision: previous?.revision ?? 0,
    levelID,
    state: new Engine(levels[levelID - 1]).initial(),
    aphorismID: chooseAphorism(previous?.aphorismID ?? null, random),
    elapsedSeconds: 0,
    result: null,
    winningTimeFinalized: false,
    statistics: previous?.statistics ?? emptyStatistics(),
  }
}

function record(save: Save, result: AttemptResult): Save {
  const difficulty = levels[save.levelID - 1].difficulty
  const field = { won: 'wins', lost: 'losses', restart: 'restarts' }[result] as 'wins' | 'losses' | 'restarts'
  const stats = save.statistics[difficulty]
  return { ...save, statistics: { ...save.statistics, [difficulty]: { ...stats, [field]: stats[field] + 1 } } }
}

export function restart(save: Save): Save {
  return newAttempt(save.levelID, save.result === null ? record(save, 'restart') : save)
}

export function settledMove(save: Save, state: State, engine: Engine): Save {
  const outcome = engine.outcome(state)
  return outcome === 'playing' ? { ...save, state } : record({ ...save, state, result: outcome }, outcome)
}

export function finalizeWin(save: Save): Save {
  if (save.result !== 'won' || save.winningTimeFinalized) return save
  const difficulty = levels[save.levelID - 1].difficulty
  const stats = save.statistics[difficulty]
  return {
    ...save, winningTimeFinalized: true,
    statistics: {
      ...save.statistics,
      [difficulty]: { ...stats, timedWins: stats.timedWins + 1, winningSeconds: stats.winningSeconds + save.elapsedSeconds },
    },
  }
}

export function statsSummary(stats: DifficultyStats) {
  const attempts = stats.wins + stats.losses + stats.restarts
  return {
    winPercentage: attempts ? stats.wins / attempts * 100 : null,
    averageSeconds: stats.timedWins ? stats.winningSeconds / stats.timedWins : null,
  }
}

function nonnegative(value: unknown): value is number {
  return typeof value === 'number' && Number.isFinite(value) && value >= 0
}

function validStats(value: unknown): value is DifficultyStats {
  return isRecord(value) && integerIn(value.wins, 0, Infinity) && integerIn(value.losses, 0, Infinity)
    && integerIn(value.restarts, 0, Infinity) && integerIn(value.timedWins, 0, value.wins)
    && nonnegative(value.winningSeconds) && (value.timedWins > 0 || value.winningSeconds === 0)
}

export function readSave(value: unknown): Save {
  if (isRecord(value) && 'version' in value && value.version !== saveVersion) {
    throw new Error('This save version is unsupported. Open Color Flow in the version that created it.')
  }
  if (isRecord(value) && value.version === saveVersion && integerIn(value.revision, 0, Infinity)
      && integerIn(value.levelID, 1, levels.length) && aphorisms.some(quote => quote.id === value.aphorismID)
      && nonnegative(value.elapsedSeconds) && typeof value.winningTimeFinalized === 'boolean'
      && (!value.winningTimeFinalized || value.result === 'won') && isRecord(value.statistics)) {
    const statistics = value.statistics
    const engine = new Engine(levels[value.levelID - 1])
    if (difficulties.every(difficulty => validStats(statistics[difficulty])) && engine.validate(value.state)) {
      const outcome = engine.outcome(value.state)
      if (value.result === (outcome === 'playing' ? null : outcome)) return value as unknown as Save
    }
  }
  throw new Error('The saved game could not be read.')
}

export class PlayTimer {
  private startedAt: number | null = null

  update(running: boolean, now: number): number {
    const elapsed = this.startedAt === null ? 0 : Math.max(0, now - this.startedAt) / 1000
    this.startedAt = running ? now : null
    return elapsed
  }
}
