import { board, checkpoint, expect, finalMove, menu, play, ready, stored, test } from './fixtures'
import { Engine } from '../../src/engine'
import { levels, solutions } from '../../src/catalog'
import type { Move } from '../../src/engine'
import losing from '../campaign/losing-branch.json' with { type: 'json' }

test('splash, accessible controls, hints, retry and statistics confirmations', async ({ page, route }) => {
  await page.goto(route)
  await expect(page.getByRole('status', { name: '', exact: true }).filter({ hasText: 'Ready offline' })).toBeVisible()
  await expect(board(page)).toHaveAccessibleName(/Circular puzzle board, lane 1/)
  const queues = page.getByRole('group', { name: 'Reserve queues' })
  await expect(queues.getByRole('button')).toHaveCount(4)
  await expect(queues.locator('.front-tin, .empty-front')).toHaveCount(4)
  await expect(queues.locator('.next-tin, .empty-next')).toHaveCount(8)
  const initial = await stored(page)
  const bounds = (await board(page).boundingBox())!
  await page.touchscreen.tap(bounds.x + bounds.width / 2, bounds.y + bounds.height / 2)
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
  for (const [slot, bucket] of state.state.buckets.entries()) {
    if (!bucket) continue
    const control = page.locator('#buckets button').nth(slot)
    await expect(control).toBeDisabled()
    await expect(control).toHaveAttribute('aria-label', new RegExp(`${bucket.paintUnits} paint units?, blocked$`))
    await expect(control.locator('.bucket-tin')).toHaveText(String(bucket.paintUnits))
  }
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

test('presents a square cascade in event order and settles the same way with reduced motion', async ({ page, route }) => {
  const engine = new Engine(levels[1])
  const path = solutions[1]
  const cascadeIndex = path.findIndex((move, index) => {
    const before = checkpoint(2, path.slice(0, index))
    return engine.apply(move, before.state).events.some(event => event.kind === 'fall')
  })
  expect(cascadeIndex).toBeGreaterThan(0)
  const save = checkpoint(2, path.slice(0, cascadeIndex))
  const move = path[cascadeIndex]
  const expected = engine.apply(move, save.state)
  await ready(page, route)
  await stored(page, save)
  await page.reload()
  await play(page, move)
  await expect(menu(page)).toBeEnabled()
  expect((await stored(page)).state).toEqual(expected.state)
  await expect(page.locator('[data-stream]')).toHaveCount(0)

  await page.emulateMedia({ reducedMotion: 'no-preference' })
  await stored(page, save)
  await page.reload()
  await page.evaluate(() => {
    const target = document.querySelector<HTMLElement>('#board')!
    const observed: string[] = []
    new MutationObserver(() => {
      const step = target.dataset.step!
      if (step !== observed.at(-1)) observed.push(step)
      target.dataset.observed = observed.join(' ')
    }).observe(target, { attributeFilter: ['data-step'] })
  })
  await play(page, move)
  await expect(menu(page)).toBeEnabled()
  const steps = expected.events.flatMap(event => event.kind === 'fill' ? ['travel', 'fill'] : [event.kind])
  const uniqueSteps = steps.filter((step, index) => step !== steps[index - 1])
  await expect(page.locator('#board')).toHaveAttribute('data-observed', ['settled', ...uniqueSteps, 'settled'].join(' '))
  expect((await stored(page)).state).toEqual(expected.state)
})
