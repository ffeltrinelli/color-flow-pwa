import { randomUUID } from 'node:crypto'
import { expect, test as base } from '@playwright/test'
import type { Page } from '@playwright/test'
import { levels, solutions } from '../../src/catalog'
import { Engine, stateKey } from '../../src/engine'
import type { Move } from '../../src/engine'
import { newAttempt, settledMove } from '../../src/progress'
import type { Save } from '../../src/progress'
import { databaseName, storeName, saveKey } from '../../src/storage'

export const test = base.extend<{ route: string }>({
  route: async ({}, use) => { await use(`/test-${randomUUID()}/`) },
})
export { expect }

export function checkpoint(levelID: number, moves: Move[] = []): Save {
  let save = newAttempt(levelID, undefined, () => 0)
  const engine = new Engine(levels[levelID - 1])
  for (const move of moves) save = settledMove(save, engine.apply(move, save.state).state, engine)
  return save
}

export function finalMove(levelID: number) {
  const path = solutions[levelID - 1]
  return { save: checkpoint(levelID, path.slice(0, -1)), move: path.at(-1)! }
}

export function offPath() {
  const engine = new Engine(levels[0])
  let state = engine.initial()
  const tracked = new Set([stateKey(state)])
  for (const move of solutions[0]) {
    state = engine.apply(move, state).state
    tracked.add(stateKey(state))
  }
  const alternate = engine.legalMoves(engine.initial()).find(move =>
    !tracked.has(stateKey(engine.apply(move, engine.initial()).state)))
  if (!alternate) throw new Error('Expected an off-path first move')
  return alternate
}

export async function play(page: Page, move: Move) {
  const name = 'take' in move ? new RegExp(`^Queue ${move.take.queue + 1}, Take`)
    : new RegExp(`^Bucket ${move.pour.slot + 1}, .*Pour$`)
  await page.getByRole('button', { name }).click()
}

export const menu = (page: Page) => page.getByRole('button', { name: 'Menu', exact: true })
export const board = (page: Page) => page.getByRole('group', { name: /puzzle board/ })

export async function ready(page: Page, route: string) {
  await page.goto(route)
  await expect(menu(page)).toBeEnabled()
  await expect.poll(() => page.evaluate(() => !!navigator.serviceWorker.controller)).toBe(true)
}

export async function stored(page: Page, replacement?: Save): Promise<Save> {
  const value = await page.evaluate(({ databaseName, storeName, saveKey, replacement }) =>
    new Promise<Save>((resolve, reject) => {
      const open = indexedDB.open(databaseName)
      open.onerror = () => reject(open.error)
      open.onsuccess = () => {
        const database = open.result
        const tx = database.transaction(storeName, replacement ? 'readwrite' : 'readonly')
        const store = tx.objectStore(storeName)
        const request = replacement ? store.put(replacement, saveKey) : store.get(saveKey)
        tx.oncomplete = () => {
          database.close()
          resolve(replacement ?? request.result)
        }
        tx.onabort = () => {
          database.close()
          reject(tx.error)
        }
      }
    }), { databaseName, storeName, saveKey, replacement })
  return value
}
