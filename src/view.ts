import { boardMarkup, palette } from './board'
import type { BoardFrame } from './board'
import type { Aphorism } from './catalog'
import type { Engine, Move } from './engine'
import { colorNames } from './level'
import type { Tin } from './level'
import type { Save } from './progress'

export function element<T extends HTMLElement>(id: string): T {
  return document.getElementById(id) as T
}

export function button(label: string, action: () => void, className = '') {
  const control = document.createElement('button')
  control.type = 'button'
  control.textContent = label
  control.className = className
  control.addEventListener('click', action)
  return control
}

export function textElement(tag: string, text: string, className = '') {
  const item = document.createElement(tag)
  item.textContent = text
  item.className = className
  return item
}

export class GameView {
  private readonly bucketButtons: HTMLButtonElement[] = []
  private readonly queueButtons: HTMLButtonElement[] = []
  readonly dialog: HTMLDialogElement
  private readonly board: HTMLElement
  private readonly quote: HTMLElement
  private readonly level: HTMLElement
  private readonly status: HTMLElement
  private readonly hint: HTMLButtonElement
  private readonly menu: HTMLButtonElement

  constructor(actions: { move: (move: Move) => void; hint: () => void; menu: () => void }) {
    element('app').innerHTML = `
      <section class="game" aria-label="Color Flow">
        <header class="game-header">
          <div class="level" id="level"></div>
          <div class="header-actions" id="header-actions"></div>
        </header>
        <div class="playfield" id="playfield">
          <div class="board" id="board"></div>
          <div class="board-quote" id="board-quote" aria-hidden="true"></div>
        </div>
        <div class="controls">
          <div class="buckets" id="buckets" role="group" aria-label="Active buckets"></div>
          <div class="queues" id="queues" role="group" aria-label="Reserve queues"></div>
        </div>
        <p id="game-status" class="game-status" role="status"></p>
        <dialog id="game-dialog" aria-labelledby="dialog-title"></dialog>
      </section>`
    this.dialog = element('game-dialog')
    this.board = element('board')
    this.quote = element('board-quote')
    this.level = element('level')
    this.status = element('game-status')
    this.hint = button('Hint', actions.hint, 'toolbar-button')
    this.menu = button('Menu', actions.menu, 'toolbar-button')
    element('header-actions').append(this.hint, this.menu)
    for (let slot = 0; slot < 3; slot++) {
      const control = button('', () => actions.move({ pour: { slot } }), 'bucket')
      this.bucketButtons.push(control)
      element('buckets').append(control)
    }
    for (let queue = 0; queue < 4; queue++) {
      const control = button('', () => actions.move({ take: { queue } }), 'queue')
      this.queueButtons.push(control)
      element('queues').append(control)
    }
  }

  update(engine: Engine, save: Save, quote: Aphorism, busy: boolean, frame?: BoardFrame) {
    this.level.textContent = `Level ${save.levelID}`
    this.level.append(textElement('span', engine.level.difficulty))
    const blocked = busy || save.result !== null
    this.hint.disabled = blocked
    this.menu.disabled = busy
    this.bucketButtons.forEach((control, slot) => {
      control.hidden = slot >= save.state.buckets.length
      if (control.hidden) return
      const tin = save.state.buckets[slot]
      const canPour = engine.canPour(slot, save.state)
      control.disabled = blocked || !canPour
      control.setAttribute('aria-label', tin
        ? `Bucket ${slot + 1}, ${describeTin(tin)}${canPour ? ', Pour' : ', blocked'}`
        : `Bucket ${slot + 1}, empty`)
      control.replaceChildren(tin ? tinGraphic(tin, 'bucket-tin', !canPour) : textElement('span', '·', 'empty-bucket'))
    })
    this.queueButtons.forEach((control, queue) => {
      const tins = engine.level.paintQueues[queue].slice(save.state.queuePositions[queue], save.state.queuePositions[queue] + 3)
      control.disabled = blocked || !engine.canTake(queue, save.state)
      const upcoming = tins.slice(1).map(describeTin).join(', then ')
      control.setAttribute('aria-label', `Queue ${queue + 1}, ${tins.length
        ? `Take ${describeTin(tins[0])}${upcoming ? `; next ${upcoming}` : ''}` : 'empty'}`)
      control.replaceChildren(...Array.from({ length: 3 }, (_, index) =>
        tins[index] ? tinGraphic(tins[index], index === 0 ? 'front-tin' : 'next-tin')
          : textElement('span', '·', index === 0 ? 'empty-front' : 'empty-next')))
    })
    this.quote.textContent = quote.text
    this.quote.dataset.kind = engine.level.boardKind
    this.draw(engine, frame ?? {
      state: save.state, rotation: engine.level.boardKind === 'circular' ? -save.state.alignedLane * 360 / engine.level.width : 0,
    }, busy)
  }

  draw(engine: Engine, frame: BoardFrame, busy: boolean, step?: string) {
    this.board.innerHTML = boardMarkup(engine.level, frame, busy)
    this.board.dataset.step = step ?? 'settled'
    const removed = engine.level.boxes.filter((box, i) =>
      frame.state.boxes[i].filledUnits === box.width * box.height).length
    this.quote.style.opacity = String(removed / engine.level.boxes.length)
  }

  showStatus(message: string, action?: HTMLButtonElement) {
    this.status.textContent = message
    if (action) this.status.append(' ', action)
  }

  open(title: string, ...content: HTMLElement[]) {
    const heading = textElement('h2', title)
    heading.id = 'dialog-title'
    this.dialog.replaceChildren(heading, ...content)
    if (!this.dialog.open) this.dialog.showModal()
    this.dialog.querySelector<HTMLElement>('button:not(:disabled)')?.focus()
  }

  focusMenu() { this.menu.focus() }

  focusHint() { this.hint.focus() }
}

function describeTin(tin: Tin): string {
  return `${colorNames[tin.color]}, ${tin.paintUnits} paint ${tin.paintUnits === 1 ? 'unit' : 'units'}`
}

function tinGraphic(tin: Tin, style: string, blocked = false) {
  const item = textElement('span', String(tin.paintUnits), `tin ${style}`)
  item.style.setProperty('--paint', palette[tin.color])
  if (blocked) {
    const lock = textElement('span', '', 'lock')
    item.append(lock)
  }
  item.setAttribute('aria-hidden', 'true')
  return item
}
