import type { APIRequestContext, BrowserContext } from '@playwright/test'
import { board, checkpoint, expect, finalMove, menu, offPath, play, ready, stored, test } from './fixtures'
import { Engine } from '../../src/engine'
import { levels, solutions } from '../../src/catalog'

async function disconnect(context: BrowserContext, request: APIRequestContext, route: string, browserName: string, version = 1) {
  // Playwright's macOS WebKit offline switch rejects navigation before dispatching to the worker.
  if (browserName === 'webkit') await request.post(`${route}control?v=${version}&offline=1`)
  else await context.setOffline(true)
}

test('starts offline in a fresh page and searches from a state off the known path', async ({ browserName, context, page, request, route }) => {
  await ready(page, route)
  await play(page, offPath())
  await expect(page.getByRole('button', { name: /^Bucket 1, (?!empty)/ })).toBeVisible()
  const previous = await stored(page)
  await disconnect(context, request, route, browserName)
  const reopened = await context.newPage()
  await reopened.goto(route)
  await expect(board(reopened)).toBeVisible()
  expect((await stored(reopened)).state).toEqual(previous.state)
  expect((await stored(reopened)).aphorismID).toBe(previous.aphorismID)
  await reopened.getByRole('button', { name: 'Hint', exact: true }).click()
  await expect(reopened.getByText('Winning continuation')).toBeVisible({ timeout: 12_000 })
})

for (const levelID of [1, 2]) {
  test(`level ${levelID} animates in order and reopens offline mid-pour`, async ({ browserName, context, page, request, route }) => {
    await page.emulateMedia({ reducedMotion: 'no-preference' })
    await ready(page, route)
    const { save, move } = finalMove(levelID)
    await stored(page, save)
    await page.reload()
    const engine = new Engine(levels[levelID - 1])
    const expected = engine.apply(move, save.state).state
    await disconnect(context, request, route, browserName)
    await page.evaluate(() => {
      const requestFrame = window.requestAnimationFrame.bind(window)
      // Hold the first rendered fill so the test closes the page during the pour.
      window.requestAnimationFrame = callback =>
        document.querySelector('#board[data-step="fill"]') ? 0 : requestFrame(callback)
    })
    await play(page, move)
    await expect.poll(() => page.evaluate(() => ({
      phase: document.querySelector<HTMLElement>('#board')?.dataset.step,
      busy: document.querySelector('.board-svg')?.getAttribute('aria-busy'),
      inputLocked: document.querySelector<HTMLButtonElement>('#header-actions button:last-child')?.disabled,
      stream: !!document.querySelector('[data-stream]')?.getBoundingClientRect().height,
    }))).toEqual({ phase: 'fill', busy: 'true', inputLocked: true, stream: true })
    expect((await stored(page)).state).toEqual(expected)
    await page.close()
    const reopened = await context.newPage()
    await reopened.goto(route)
    await expect(reopened.getByRole('heading', { name: 'Level complete' })).toBeVisible()
    await expect(board(reopened)).toHaveAttribute('aria-busy', 'false')
    await expect(reopened.locator('[data-stream]')).toHaveCount(0)
    const savedWin = await stored(reopened)
    expect(savedWin.state).toEqual(expected)
    expect(savedWin.winningTimeFinalized).toBe(true)
    expect(savedWin.statistics[engine.level.difficulty].wins).toBe(1)
    expect(savedWin.statistics[engine.level.difficulty].timedWins).toBe(1)
  })
}

test('retries first-time setup after a required file becomes available', async ({ page, request, route }) => {
  await request.post(`${route}control?missing=art%2Fstone.webp`)
  await page.goto(route)
  await expect(page.getByRole('button', { name: 'Retry', exact: true })).toBeVisible({ timeout: 35_000 })
  await request.post(`${route}control`)
  await page.getByRole('button', { name: 'Retry', exact: true }).click()
  await expect(page.getByText('Ready offline')).toBeVisible()
  await expect(menu(page)).toBeEnabled()
})

test('stages complete updates while an incomplete release leaves the last version playable', async ({ browserName, context, page, request, route }) => {
  await ready(page, route)
  const save = checkpoint(3, solutions[2].slice(0, 3))
  await stored(page, { ...save, revision: 1 })
  await page.reload()
  await expect(page.locator('#level')).toContainText('Level 3')
  await request.post(`${route}control?v=2&missing=art%2Fstone.webp`)
  const failed = await page.evaluate(async () => {
    const registration = (await navigator.serviceWorker.getRegistration())!
    const updated = new Promise<string>(resolve => registration.addEventListener('updatefound', () => {
      const worker = registration.installing!
      worker.addEventListener('statechange', () => {
        if (worker.state === 'installed' || worker.state === 'redundant') resolve(worker.state)
      })
    }, { once: true }))
    await registration.update()
    return updated
  })
  expect(failed).toBe('redundant')
  await disconnect(context, request, route, browserName)
  const old = await context.newPage()
  await old.goto(route)
  await expect(old.locator('html')).toHaveAttribute('data-release', '1')
  await expect(old.locator('#level')).toContainText('Level 3')
  expect((await stored(old)).state).toEqual(save.state)
  if (browserName !== 'webkit') await context.setOffline(false)
  await request.post(`${route}control?v=3`)
  await expect.poll(() => page.evaluate(async () => {
    const registration = await navigator.serviceWorker.getRegistration()
    if (!registration) return false
    if (registration.waiting) return true
    // Startup can still have an update request in flight from the disconnected launch.
    await registration.update().catch(() => undefined)
    return Boolean(registration.waiting)
  })).toBe(true)
  await expect(old.locator('html')).toHaveAttribute('data-release', '1')
  await page.close()
  await old.close()
  await disconnect(context, request, route, browserName, 3)
  const updated = await context.newPage()
  await updated.goto(route)
  await expect(updated.locator('html')).toHaveAttribute('data-release', '3')
  await expect(updated.locator('#level')).toContainText('Level 3')
  expect((await stored(updated)).state).toEqual(save.state)
})
