import type { Fill, State } from './engine'
import { center, fillRadius, sector, sectorPath } from './geometry'
import type { Point } from './geometry'
import { capacity, colorNames } from './level'
import type { Box, Color, Level } from './level'

export const palette: Record<Color, string> = {
  R: '#f47770', G: '#83cc82', B: '#61c5eb', Y: '#f9c561', P: '#bd99ec',
}

export interface BoardFrame {
  state: State
  rotation: number
  showing?: { fill: Fill; row: number; units: number; streaming: boolean }
  falling?: ReadonlyMap<number, number>
}

interface TrayGraphic { rim: string; well: string; paint: string; surface: Point }

function rect(x: number, y: number, width: number, height: number, radius: number) {
  return `<rect x="${x}" y="${y}" width="${width}" height="${height}" rx="${radius}"/>`
}

function squareTray(box: Box, row: number, level: Level, fraction: number): TrayGraphic {
  const cell = Math.min(316 / level.width, 316 / level.height)
  const x = center.x - level.width * cell / 2 + box.column * cell
  const y = center.y - level.height * cell / 2 + row * cell
  const width = box.width * cell
  const height = box.height * cell
  const inset = Math.min(5, cell / 5)
  const wellHeight = height - 2 * inset
  const top = y + inset + wellHeight * (1 - fraction)
  return {
    rim: rect(x + 1, y + 1, width - 2, height - 2, 6),
    well: rect(x + inset, y + inset, width - 2 * inset, wellHeight, 3),
    paint: rect(x + inset, top, width - 2 * inset, wellHeight * fraction, 0),
    surface: { x: x + width / 2, y: top },
  }
}

function circularTray(box: Box, row: number, level: Level, fraction: number): TrayGraphic {
  const rim = sector(box, row, level.width, level.height, 1)
  const well = sector(box, row, level.width, level.height, 3.75)
  const crest = fillRadius(well.inner, well.outer, fraction)
  return {
    rim: `<path d="${sectorPath(rim)}"/>`,
    well: `<path d="${sectorPath(well)}"/>`,
    paint: `<path d="${sectorPath({ ...well, outer: crest })}"/>`,
    surface: { x: center.x, y: center.y - crest },
  }
}

export function boardMarkup(level: Level, frame: BoardFrame, busy: boolean): string {
  const circular = level.boardKind === 'circular'
  const { state, showing } = frame
  const label = circular
    ? `Circular puzzle board, lane ${state.alignedLane + 1} beneath the pour pointer`
    : 'Square puzzle board'
  let stream = ''
  const trays = level.boxes.map((box, index) => {
    const current = state.boxes[index]
    const showingBox = showing?.fill.boxID === box.id ? showing : undefined
    const units = showingBox?.units ?? current.filledUnits
    if (!showingBox && units === capacity(box)) return ''
    const row = showingBox?.row ?? frame.falling?.get(box.id) ?? current.row
    const shape = circular ? circularTray : squareTray
    const { rim, well, paint, surface } = shape(box, row, level, units / capacity(box))
    if (showingBox?.streaming) {
      const entryX = circular ? center.x : entryPosition(level, showingBox.fill.entry.column)
      stream = streamMarkup(entryX, surface.y, palette[box.color])
    }
    const position = circular ? `band ${current.row + 1}, lane` : `row ${current.row + 1}, column`
    const summary = `${colorNames[box.color]}, ${position} ${box.column + 1}, ${current.filledUnits} of ${capacity(box)} paint units`
    return `<g role="img" aria-label="${summary}" data-box="${box.id}" style="--paint:${palette[box.color]}">
      <g class="tray-rim">${rim}</g><g class="tray-well">${well}</g>
      <clipPath id="well-${box.id}">${well}</clipPath>
      ${units ? `<g class="tray-fill" clip-path="url(#well-${box.id})">${paint}</g>` : ''}
    </g>`
  }).join('')
  return `<svg class="board-svg" viewBox="0 0 360 374" role="group" aria-label="${label}" aria-busy="${busy}">
    <defs>
      <linearGradient id="tray-glint" x2="0" y2="1">
        <stop stop-color="#fff6d4" stop-opacity=".85"/><stop offset="1" stop-color="#1b1028" stop-opacity=".65"/>
      </linearGradient>
    </defs>
    ${circular ? '<circle class="hub" cx="180" cy="210" r="37" aria-hidden="true"/>' : ''}
    <g transform="rotate(${frame.rotation} 180 210)">${trays}</g>
    ${circular ? '<path class="pointer" d="M173 38 Q180 34 187 38 L182 48 Q180 51 178 48Z" aria-hidden="true"/>' : ''}
    ${stream}
  </svg>`
}

function entryPosition(level: Level, lane: number) {
  const cell = Math.min(316 / level.width, 316 / level.height)
  return center.x + (lane + 0.5 - level.width / 2) * cell
}

function streamMarkup(x: number, y: number, color: string) {
  return `<g aria-hidden="true" data-stream>
    <path d="M${x - 3} 33 Q${x + 3} 44 ${x} ${y}" fill="none" stroke="#29172f" stroke-width="8" stroke-linecap="round"/>
    <path d="M${x - 3} 33 Q${x + 3} 44 ${x} ${y}" fill="none" stroke="${color}" stroke-width="5" stroke-linecap="round"/>
    <path d="M${x - 4} 34 Q${x + 2} 44 ${x - 1} ${y - 2}" fill="none" stroke="#fff4dd" stroke-opacity=".65" stroke-width="1"/>
    <g transform="translate(${x - 13} 22) rotate(-35)" stroke="#29172f" stroke-width="2">
      <path d="M-15 -8 H15 L11 12 Q0 16 -11 12Z" fill="${color}"/>
      <ellipse cx="0" cy="-8" rx="15" ry="4" fill="#ffe5b5"/>
    </g>
  </g>`
}
