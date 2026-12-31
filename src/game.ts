import { aphorisms, levels, solutions } from './catalog'
import { Engine } from './engine'
import type { Move } from './engine'
import { requestHint } from './hint-client'
import type { HintResult } from './hints'
import { colorNames, difficulties } from './level'
import { animatePour } from './pour-animation'
import { emptyStatistics, finalizeWin, newAttempt, PlayTimer, restart, settledMove, statsSummary } from './progress'
import type { Save } from './progress'
import { writeProgress } from './storage'
import { button, GameView, textElement } from './view'

type Overlay = 'menu' | 'hints' | 'retry' | 'statistics' | 'clear' | 'result'

export class Game {
  private readonly view: GameView
  private readonly timer = new PlayTimer()
  private engine: Engine
  private overlay: Overlay | null = null
  private busy = false
  private animation?: AbortController
  private cancelHint?: () => void
  private checkpointPending = false

  constructor(private readonly database: IDBDatabase, private save: Save) {
    this.engine = new Engine(levels[save.levelID - 1])
    this.view = new GameView({
      move: move => void this.play(move),
      hint: () => this.openHints(),
      menu: () => this.openMenu(),
    })
    this.view.dialog.addEventListener('cancel', event => {
      event.preventDefault()
      if (this.busy || this.overlay === 'result') return
      if (this.save.result) this.showResult()
      else this.closeOverlay()
    })
    document.addEventListener('visibilitychange', () => this.visibilityChanged())
    window.addEventListener('pagehide', () => this.visibilityChanged(true))
    this.render()
    this.showResult()
    this.updateTimer()
  }

  private render() {
    const quote = aphorisms.find(item => item.id === this.save.aphorismID)!
    this.view.update(this.engine, this.save, quote, this.busy)
  }

  private updateTimer(running = !document.hidden && !this.overlay
    && (this.save.result === null || !!this.animation)) {
    const elapsed = this.timer.update(running, performance.now())
    if (elapsed > 0) this.save = { ...this.save, elapsedSeconds: this.save.elapsedSeconds + elapsed }
  }

  private visibilityChanged(leaving = document.hidden) {
    if (leaving) {
      this.updateTimer(false)
      this.animation?.abort()
      if (this.overlay === 'hints') this.closeOverlay()
      this.checkpointPending = true
      void this.checkpoint()
    } else {
      this.updateTimer()
    }
  }

  private async checkpoint() {
    if (this.busy || !this.checkpointPending) return
    this.checkpointPending = false
    const snapshot = this.save
    this.busy = true
    try {
      await this.commit(snapshot)
    } catch (error) {
      this.reportError(error, () => {
        this.checkpointPending = true
        void this.checkpoint()
      })
    } finally {
      this.busy = false
      if (this.checkpointPending) void this.checkpoint()
    }
  }

  private async commit(next: Save) {
    const previous = this.save
    const written = await writeProgress(this.database, next, previous.revision)
    // Visibility changes can checkpoint this same attempt while storage is settling.
    const extra = this.save.elapsedSeconds - previous.elapsedSeconds
    this.save = { ...written, elapsedSeconds: written.elapsedSeconds + Math.max(0, extra) }
  }

  private async play(move: Move) {
    if (this.busy || this.overlay || this.save.result) return
    const focused = document.activeElement as HTMLElement | null
    const previous = this.save.state
    const transition = this.engine.apply(move, previous)
    this.updateTimer()
    await this.run(async () => {
      await this.commit(settledMove(this.save, transition.state, this.engine))
      if (transition.events.length) await this.present(previous, transition.events)
      this.showResult()
    }, () => {
      if (this.save.state === previous) void this.play(move)
      else void this.finishInterruptedWin()
    })
    if (!this.overlay && (document.activeElement === document.body || document.activeElement === focused)) {
      if (focused instanceof HTMLButtonElement && !focused.disabled) focused.focus()
      else this.view.focusMenu()
    }
  }

  private async present(previous: Save['state'], events: ReturnType<Engine['apply']>['events']) {
    this.animation = new AbortController()
    if (document.hidden) this.animation.abort()
    this.updateTimer()
    try {
      await animatePour(this.engine, previous, events, (frame, step) => {
        this.view.draw(this.engine, frame, true, step)
      }, this.animation.signal)
    } finally {
      this.updateTimer(false)
      this.animation = undefined
    }
    const next = finalizeWin(this.save)
    await this.commit(next)
    this.updateTimer()
  }

  private async finishInterruptedWin() {
    await this.run(async () => {
      await this.commit(finalizeWin(this.save))
      this.showResult()
    }, () => void this.finishInterruptedWin())
  }

  private async run(action: () => Promise<void>, retry: () => void) {
    if (this.busy) return
    this.busy = true
    const focused = document.activeElement
    this.view.showStatus('')
    this.render()
    this.view.dialog.querySelectorAll('button').forEach(control => { control.disabled = true })
    try {
      await action()
    } catch (error) {
      this.view.dialog.querySelectorAll('button').forEach(control => { control.disabled = false })
      this.reportError(error, retry)
    } finally {
      this.busy = false
      this.render()
      if (this.view.dialog.open && focused instanceof HTMLButtonElement && this.view.dialog.contains(focused)) focused.focus()
      if (this.checkpointPending) void this.checkpoint()
    }
  }

  private reportError(error: unknown, retry: () => void) {
    const message = error instanceof Error ? error.message : 'Could not save your game.'
    const action = button('Try again', retry, 'inline-retry')
    if (this.view.dialog.open) {
      this.view.dialog.querySelector('.save-error')?.remove()
      const warning = textElement('p', message, 'save-error')
      warning.setAttribute('role', 'alert')
      warning.append(' ', action)
      this.view.dialog.append(warning)
      action.focus()
    } else {
      this.view.showStatus(message, action)
      action.focus()
    }
  }

  private open(overlay: Overlay, title: string, ...content: HTMLElement[]) {
    this.overlay = overlay
    this.updateTimer(false)
    this.view.open(title, ...content)
  }

  private closeOverlay() {
    const closed = this.overlay
    this.cancelHint?.()
    this.cancelHint = undefined
    this.overlay = null
    this.view.dialog.close()
    this.updateTimer()
    if (closed === 'hints') this.view.focusHint()
    else if (!this.busy) this.view.focusMenu()
  }

  private openMenu() {
    if (this.busy) return
    this.open('menu', 'Paused',
      button('Resume', () => this.closeOverlay(), 'primary'),
      button('Retry level', () => this.confirmRetry()),
      button('Statistics', () => this.openStatistics()),
    )
  }

  private confirmRetry() {
    this.open('retry', 'Retry this level?',
      textElement('p', 'Your current attempt will end and the board will reset.'),
      button('Retry level', () => this.replaceAttempt(() => restart(this.save)), 'primary'),
      button('Cancel', () => this.openMenu()),
    )
  }

  private replaceAttempt(create: () => Save) {
    void this.run(async () => {
      await this.commit(create())
      this.engine = new Engine(levels[this.save.levelID - 1])
      this.closeOverlay()
    }, () => this.replaceAttempt(create)).then(() => {
      if (!this.overlay) this.view.focusMenu()
    })
  }

  private openStatistics(fromResult = false) {
    const rows = difficulties.map(difficulty => {
      const row = document.createElement('tr')
      const heading = textElement('th', difficulty)
      heading.setAttribute('scope', 'row')
      const { winPercentage, averageSeconds } = statsSummary(this.save.statistics[difficulty])
      row.append(heading, textElement('td', winPercentage === null ? '—' : `${winPercentage.toFixed(0)}%`),
        textElement('td', averageSeconds === null ? '—' : `${averageSeconds.toFixed(1)} s`))
      return row
    })
    const table = document.createElement('table')
    table.innerHTML = '<thead><tr><th scope="col">Difficulty</th><th scope="col">Win rate</th><th scope="col">Average winning time</th></tr></thead>'
    table.createTBody().append(...rows)
    this.open('statistics', 'Statistics', table,
      button('Back', () => fromResult ? this.showResult() : this.openMenu(), 'primary'),
      button('Clear statistics', () => this.confirmClear(fromResult)),
    )
  }

  private confirmClear(fromResult: boolean) {
    const clear = () => void this.run(async () => {
      await this.commit({ ...this.save, statistics: emptyStatistics() })
      this.openStatistics(fromResult)
    }, clear)
    this.open('clear', 'Clear statistics?',
      textElement('p', 'All recorded attempts and winning times will be cleared.'),
      button('Clear statistics', clear, 'primary'),
      button('Cancel', () => this.openStatistics(fromResult)),
    )
  }

  private showResult() {
    if (!this.save.result) return
    const statistics = button('Statistics', () => this.openStatistics(true))
    if (this.save.result === 'lost') {
      this.open('result', 'Out of moves',
        textElement('p', 'Try a different order to keep space for the colors you need.'),
        button('Try again', () => this.replaceAttempt(() => restart(this.save)), 'primary'),
        statistics,
      )
      return
    }
    const quote = aphorisms.find(item => item.id === this.save.aphorismID)!
    const last = this.save.levelID === levels.length
    this.open('result', last ? 'Campaign complete' : 'Level complete',
      textElement('blockquote', quote.text),
      textElement('p', `${quote.author} · ${quote.work}`, 'attribution'),
      button(last ? 'Start Again' : 'Next level', () =>
        this.replaceAttempt(() => newAttempt(last ? 1 : this.save.levelID + 1, this.save)), 'primary'),
      statistics,
    )
  }

  private openHints() {
    if (this.busy || this.save.result) return
    const status = textElement('p', 'Looking for a winning path…')
    status.setAttribute('role', 'status')
    const result = document.createElement('div')
    const river = document.createElement('img')
    river.src = './art/river.webp'
    river.alt = ''
    river.className = 'hint-river'
    const stone = document.createElement('img')
    stone.src = './art/stone.webp'
    stone.alt = ''
    stone.className = 'hint-stone'
    const artwork = document.createElement('div')
    artwork.className = 'hint-artwork'
    artwork.append(river, stone)
    this.open('hints', 'Hint', artwork, status, result, button('Close hint', () => this.closeOverlay(), 'primary'))
    this.cancelHint = requestHint({
      level: this.engine.level, state: this.save.state, solution: solutions[this.save.levelID - 1],
    }, hint => this.showHint(hint, status, result))
  }

  private showHint(hint: HintResult, status: HTMLElement, result: HTMLElement) {
    if (this.overlay !== 'hints') return
    if (hint.kind !== 'steps') {
      status.textContent = hint.kind === 'unwinnable'
        ? 'There is no winning path from this board.' : 'The search ended before a winning path could be confirmed.'
      return
    }
    status.textContent = 'Winning continuation'
    const list = document.createElement('ol')
    for (const { move, target } of hint.steps) {
      const name = colorNames[target.color]
      const entry = textElement('li', 'take' in move
        ? `Take ${name} from queue ${move.take.queue + 1}`
        : `Pour ${name} from bucket ${move.pour.slot + 1}`)
      list.append(entry)
    }
    result.replaceChildren(list)
  }
}
