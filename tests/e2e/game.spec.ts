import { board, checkpoint, expect, finalMove, menu, play, ready, stored, test } from './fixtures'
import { Engine } from '../../src/engine'
import { levels, solutions } from '../../src/catalog'
import type { Move } from '../../src/engine'
import losing from '../campaign/losing-branch.json'

test('splash, accessible controls, hints, retry and statistics confirmations', async ({ page, route }) => {
  await page.goto(route)
  await expect(page.getByRole('status', { name: '', exact: true }).filter({ hasText: 'Ready offline' })).toBeVisible()
  await expect(board(page)).toHaveAccessibleName(/Circular puzzle board, lane 1/)
  const queues = page.getByRole('group', { name: 'Reserve queues' })
  await expect(queues.getByRole('button')).toHaveCount(4)
  await expect(queues.locator('.front-tin')).toHaveCount(4)
  await expect(queues.locator('.next-tin')).toHaveCount(8)
  const initial = await stored(page)
  await board(page).click()
  expect((await stored(page)).state).toEqual(initial.state)
  await page.getByRole('button', { name: 'Hint', exact: true }).click()
  const closeHint = page.getByRole('button', { name: 'Close hint' })
  await expect(closeHint).toBeFocused()
  await expect(page.getByText('Winning continuation')).toBeVisible()
  await expect(page.getByRole('listitem')).toHaveCount(5)
  await closeHint.click()
  await expect(page.getByRole('button', { name: 'Hint', exact: true })).toBeFocused()
  await play(page, solutions[0][0])
  await expect(page.getByRole('button', { name: /^Bucket 1, .*Pour$/ })).toBeEnabled()
  await menu(page).click()
  await page.getByRole('button', { name: 'Retry level' }).click()
  await page.getByRole('button', { name: 'Cancel' }).click()
  await expect(page.getByRole('heading', { name: 'Paused' })).toBeVisible()
  await page.getByRole('button', { name: 'Retry level' }).click()
  await page.getByRole('button', { name: 'Retry level' }).click()
  await expect(page.getByRole('button', { name: 'Bucket 1, empty' })).toBeVisible()
  expect((await stored(page)).aphorismID).not.toBe(initial.aphorismID)
  await menu(page).click()
  await page.getByRole('button', { name: 'Statistics', exact: true }).click()
  await expect(page.getByRole('cell', { name: '0%' })).toBeVisible()
  await page.getByRole('button', { name: 'Clear statistics' }).click()
  await page.getByRole('button', { name: 'Cancel' }).click()
  await expect(page.getByRole('cell', { name: '0%' })).toBeVisible()
  await page.getByRole('button', { name: 'Clear statistics' }).click()
  await page.getByRole('button', { name: 'Clear statistics' }).click()
  await expect(page.getByRole('cell', { name: '0%' })).toHaveCount(0)
})

for (const [level, next] of [[1, 2], [2, 3], [50, 1]]) {
  test(`wins level ${level}, restores its quote and advances to ${next}`, async ({ page, route }) => {
    await ready(page, route)
    const { save, move } = finalMove(level)
    await stored(page, save)
    await page.reload()
    await play(page, move)
    const title = level === 50 ? 'Campaign complete' : 'Level complete'
    await expect(page.getByRole('heading', { name: title })).toBeVisible()
    const quote = page.getByRole('blockquote')
    await expect(quote).toHaveText('A little learning is a dangerous thing.')
    await expect(page.getByText('Alexander Pope · An Essay on Criticism')).toBeVisible()
    const after = await stored(page)
    expect(after.statistics[levels[level - 1].difficulty].wins).toBe(1)
    expect(after.winningTimeFinalized).toBe(true)
    await page.reload()
    await expect(page.getByRole('heading', { name: title })).toBeVisible()
    await expect(quote).toHaveText('A little learning is a dangerous thing.')
    await page.getByRole('button', { name: level === 50 ? 'Start Again' : 'Next level' }).click()
    await expect(page.locator('#level')).toContainText(`Level ${next}`)
    expect((await stored(page)).statistics).toEqual(after.statistics)
  })
}

test('replays a losing branch through controls and preserves blocked quantities', async ({ page, route }) => {
  await ready(page, route)
  const level = Number(Object.keys(losing)[0])
  const loss = Object.values(losing)[0] as Move[]
  await stored(page, checkpoint(level))
  await page.reload()
  for (const move of loss) await play(page, move)
  await expect(page.getByRole('heading', { name: 'Out of moves' })).toBeVisible()
  const state = await stored(page)
  expect(state.result).toBe('lost')
  expect(state.statistics[levels[level - 1].difficulty].losses).toBe(1)
  await page.reload()
  await expect(page.getByRole('heading', { name: 'Out of moves' })).toBeVisible()
  await page.getByRole('button', { name: 'Try again', exact: true }).click()
  await expect(menu(page)).toBeEnabled()
  expect((await stored(page)).statistics).toEqual(state.statistics)
})

test('interrupted IndexedDB write leaves the move available for a single retry', async ({ page, route }) => {
  await ready(page, route)
  await page.evaluate(() => {
    const put = IDBObjectStore.prototype.put
    IDBObjectStore.prototype.put = function (...args) {
      IDBObjectStore.prototype.put = put
      const request = put.apply(this, args)
      this.transaction.abort()
      return request
    }
  })
  const before = await stored(page)
  const move = solutions[0][0]
  await play(page, move)
  await expect(page.getByText('Could not save your game. Try again.')).toBeVisible()
  expect(await stored(page)).toEqual(before)
  await page.getByRole('button', { name: 'Try again', exact: true }).click()
  await expect(page.getByRole('button', { name: /^Bucket 1, .*Pour$/ })).toBeEnabled()
  const engine = new Engine(levels[0])
  expect((await stored(page)).state).toEqual(engine.apply(move, before.state).state)
})

test('closing a pending hint keeps controls responsive and discards late results', async ({ page, route }) => {
  await page.addInitScript(() => {
    const WorkerConstructor = window.Worker
    window.Worker = class extends WorkerConstructor {
      override postMessage() {}
    }
  })
  await ready(page, route)
  await page.getByRole('button', { name: 'Hint', exact: true }).click()
  await expect(page.getByText('Looking for a winning path…')).toBeVisible()
  await page.getByRole('button', { name: 'Close hint' }).click()
  await expect(menu(page)).toBeEnabled()
  await expect(page.getByRole('dialog')).toHaveCount(0)
})
