const prefix = `color-flow:${self.registration.scope}:`
const cacheName = prefix + release
const absolute = path => new URL(path, self.registration.scope).href
const releaseURLs = new Set(assets.map(absolute))

self.addEventListener('install', event => {
  event.waitUntil((async () => {
    const cache = await caches.open(cacheName)
    try {
      // addAll is atomic. Bypass HTTP caches so install checks the deployed files.
      await cache.addAll([...releaseURLs].map(url => new Request(url, { cache: 'reload' })))
    } catch (error) {
      await caches.delete(cacheName)
      throw error
    }
  })())
})

self.addEventListener('activate', event => {
  event.waitUntil((async () => {
    const names = await caches.keys()
    await Promise.all(names.filter(name => name.startsWith(prefix) && name !== cacheName)
      .map(name => caches.delete(name)))
    await self.clients.claim()
  })())
})

self.addEventListener('fetch', event => {
  if (event.request.method !== 'GET') return
  const url = new URL(event.request.url)
  if (event.request.mode === 'navigate' && url.href.startsWith(self.registration.scope)) {
    event.respondWith(fromRelease(absolute('./index.html'), event.request))
    return
  }
  if (releaseURLs.has(url.href)) event.respondWith(fromRelease(url.href, event.request))
})

async function fromRelease(url, request) {
  const cache = await caches.open(cacheName)
  return await cache.match(url) ?? fetch(request)
}
