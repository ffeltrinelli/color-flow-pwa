const setupTimeout = 30_000

export async function prepareOffline(): Promise<boolean> {
  if (import.meta.env.DEV) return false
  if (!('serviceWorker' in navigator)) throw new Error('Offline setup requires a supported browser and HTTPS.')
  const serviceWorker = navigator.serviceWorker
  const existing = await serviceWorker.getRegistration()
  if (serviceWorker.controller && existing) {
    // The browser activates a fully staged update after the previous release has no open clients.
    void existing.update().catch(() => undefined)
    return false
  }

  const registration = await serviceWorker.register('./sw.js', { updateViaCache: 'none' })
  await waitForControl(serviceWorker, registration)
  void navigator.storage?.persist?.().catch(() => undefined)
  return true
}

function waitForControl(container: ServiceWorkerContainer, registration: ServiceWorkerRegistration) {
  return new Promise<void>((resolve, reject) => {
    const listeners = new AbortController()
    const { signal } = listeners
    const timeout = window.setTimeout(() => finish(new Error('Offline setup did not finish.')), setupTimeout)
    function finish(error?: Error) {
      listeners.abort()
      clearTimeout(timeout)
      if (error) reject(error)
      else resolve()
    }
    function checkControl() {
      if (container.controller) finish()
    }
    function watchInstall() {
      const worker = registration.installing ?? registration.waiting ?? registration.active
      if (!worker) return
      function checkWorker() {
        if (worker?.state === 'redundant' && !container.controller) {
          finish(new Error('Offline setup was interrupted.'))
        }
      }
      worker.addEventListener('statechange', checkWorker, { signal })
      checkWorker()
    }
    container.addEventListener('controllerchange', checkControl, { signal })
    registration.addEventListener('updatefound', watchInstall, { signal })
    // An earlier attempt may already have reached the redundant state.
    if (!registration.installing && !registration.waiting && !registration.active) {
      void registration.update().catch(() => finish(new Error('Offline setup was interrupted.')))
    }
    watchInstall()
    checkControl()
  })
}
