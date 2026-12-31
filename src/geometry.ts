import type { Box } from './level'

export function fillRadius(inner: number, outer: number, fraction: number): number {
  return Math.sqrt(inner ** 2 + Math.min(1, Math.max(0, fraction)) * (outer ** 2 - inner ** 2))
}

export function counterclockwiseRotation(degrees: number, lane: number, lanes: number): number {
  const distance = ((degrees + lane * 360 / lanes) % 360 + 360) % 360
  return degrees - (distance > 360 - 1e-8 ? 0 : distance)
}

export interface Sector { inner: number; outer: number; start: number; end: number }
export interface Point { x: number; y: number }

export const center = { x: 180, y: 210 }
const radius = 158
const hub = radius / 4

export function sector(box: Box, row: number, lanes: number, bands: number, inset: number): Sector {
  const band = (radius - hub) / bands
  const outer = radius - row * band - inset
  const inner = radius - (row + box.height) * band + inset
  const angle = 2 * Math.PI / lanes
  const boundary = -Math.PI / 2 - angle / 2
  const trim = Math.min(inset / ((inner + outer) / 2), angle * box.width / 5)
  return {
    inner, outer,
    start: boundary + box.column * angle + trim,
    end: boundary + (box.column + box.width) * angle - trim,
  }
}

export function polar(radius: number, angle: number): Point {
  return { x: center.x + radius * Math.cos(angle), y: center.y + radius * Math.sin(angle) }
}

export function sectorPath({ inner, outer, start, end }: Sector): string {
  const point = (r: number, a: number) => {
    const { x, y } = polar(r, a)
    return `${x} ${y}`
  }
  const large = end - start > Math.PI ? 1 : 0
  return `M ${point(outer, start)} A ${outer} ${outer} 0 ${large} 1 ${point(outer, end)}
    L ${point(inner, end)} A ${inner} ${inner} 0 ${large} 0 ${point(inner, start)} Z`
}
