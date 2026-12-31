import { createServer } from 'node:http'
import { readFile } from 'node:fs/promises'
import path from 'node:path'

const root = path.resolve('dist')
await readFile(path.join(root, 'sw.js'))
const controls = new Map()
const types = {
  '.html': 'text/html; charset=utf-8', '.css': 'text/css', '.js': 'text/javascript',
  '.png': 'image/png', '.webp': 'image/webp', '.webmanifest': 'application/manifest+json',
}

createServer(async (request, response) => {
  const url = new URL(request.url, 'http://localhost')
  if (url.pathname === '/health') {
    response.end('ok')
    return
  }
  const [, run, ...parts] = url.pathname.split('/')
  if (!/^test-[a-z0-9-]+$/.test(run)) {
    response.writeHead(404).end()
    return
  }
  if (request.method === 'POST' && parts[0] === 'control') {
    controls.set(run, { version: url.searchParams.get('v') ?? '1', missing: url.searchParams.get('missing'), offline: url.searchParams.has('offline') })
    response.end('ok')
    return
  }
  const settings = controls.get(run) ?? { version: '1' }
  if (settings.offline) {
    response.writeHead(503, { 'Cache-Control': 'no-store' }).end('Origin unavailable')
    return
  }
  const name = parts.join('/') || 'index.html'
  if (name === settings.missing) {
    response.writeHead(503).end('Simulated download failure')
    return
  }
  try {
    let source = await readFile(path.join(root, name))
    if (name === 'sw.js') source = source.toString().replace(/^const release = "([^"]+)"/, `const release = "$1-${settings.version}"`)
    if (name === 'index.html') source = source.toString().replace('<html lang="en">', `<html lang="en" data-release="${settings.version}">`)
    response.writeHead(200, {
      'Content-Type': types[path.extname(name)] ?? 'application/octet-stream',
      'Cache-Control': 'no-store',
    }).end(source)
  } catch {
    response.writeHead(404).end()
  }
}).listen(4173)
