import { createHash } from 'node:crypto'
import { readdir, readFile, writeFile } from 'node:fs/promises'

const assets = (await readdir('dist', { recursive: true, withFileTypes: true }))
  .filter(entry => entry.isFile() && entry.name !== 'sw.js')
  .map(entry => `${entry.parentPath}/${entry.name}`.replace(/^dist\//, './'))
  .sort()
const script = await readFile(new URL('./service-worker.js', import.meta.url), 'utf8')
const hash = createHash('sha256').update(script)
for (const asset of assets) hash.update(asset).update(await readFile(new URL(asset, new URL('../dist/', import.meta.url))))
const release = hash.digest('hex').slice(0, 20)
await writeFile('dist/sw.js', `const release = ${JSON.stringify(release)}\nconst assets = ${JSON.stringify(assets)}\n${script}`)
