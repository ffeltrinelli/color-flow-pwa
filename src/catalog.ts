import rawLevels from './data/levels.json' with { type: 'json' }
import rawSolutions from './data/solutions.json' with { type: 'json' }
import aphorisms from './data/aphorisms.json' with { type: 'json' }
import type { Level } from './level'
import type { Move } from './engine'

export const levels = rawLevels as Level[]
export const solutions: Move[][] = rawSolutions
export { aphorisms }
export type Aphorism = typeof aphorisms[number]

export function chooseAphorism(previous: string | null, random = Math.random): string {
  const choices = aphorisms.filter(quote => quote.id !== previous)
  return choices[Math.floor(random() * choices.length)].id
}
