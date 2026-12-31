import type { BoardFrame } from './board'
import type { Engine, Fill, PourEvent, State } from './engine'
import { counterclockwiseRotation } from './geometry'

function tween(duration: number, draw: (fraction: number) => void, signal: AbortSignal): Promise<void> {
  if (signal.aborted) return Promise.resolve()
  return new Promise(resolve => {
    let frame = 0
    const start = performance.now()
    const finish = () => {
      cancelAnimationFrame(frame)
      signal.removeEventListener('abort', finish)
      resolve()
    }
    function tick(now: number) {
      const fraction = Math.min(1, (now - start) / duration)
      draw(fraction)
      if (fraction < 1) frame = requestAnimationFrame(tick)
      else finish()
    }
    signal.addEventListener('abort', finish, { once: true })
    draw(0)
    frame = requestAnimationFrame(tick)
  })
}

export async function animatePour(
  engine: Engine, initial: State, events: PourEvent[],
  draw: (frame: BoardFrame, event: PourEvent['kind'] | 'travel') => void, signal: AbortSignal,
) {
  if (matchMedia('(prefers-reduced-motion: reduce)').matches) return
  const { width, boardKind, boxes } = engine.level
  const circular = boardKind === 'circular'
  let state = initial
  let rotation = circular ? -state.alignedLane * 360 / width : 0
  let fullTray: BoardFrame['showing']

  async function fillTray(fill: Fill) {
    const index = boxes.findIndex(box => box.id === fill.boxID)
    const row = state.boxes[index].row
    const destination = circular ? counterclockwiseRotation(rotation, fill.entry.column, width) : 0
    await tween(destination === rotation ? 105 : 230, fraction => {
      draw({ state, rotation: rotation + (destination - rotation) * fraction }, 'travel')
    }, signal)
    rotation = destination
    const display = circular ? { ...state, alignedLane: fill.entry.column } : state
    await tween(190 + Math.min(fill.toUnits - fill.fromUnits, 5) * 28, fraction => {
      const units = fill.fromUnits + (fill.toUnits - fill.fromUnits) * fraction
      draw({ state: display, rotation, showing: { fill, row, units, streaming: true } }, 'fill')
    }, signal)
    fullTray = { fill, row, units: fill.toUnits, streaming: false }
  }

  for (const event of events) {
    if (signal.aborted) return
    if (event.kind === 'fill') await fillTray(event)
    if (event.kind === 'remove') {
      await tween(75, () => draw({ state, rotation, showing: fullTray }, 'remove'), signal)
      fullTray = undefined
    }
    if (event.kind === 'fall') {
      await tween(135, fraction => {
        const falling = new Map(event.falls.map(fall => [
          fall.boxID, fall.fromRow + (fall.toRow - fall.fromRow) * fraction,
        ]))
        draw({ state, rotation, falling }, 'fall')
      }, signal)
    }
    state = engine.present(event, state)
  }
}
