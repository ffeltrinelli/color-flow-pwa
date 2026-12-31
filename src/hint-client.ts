import type { HintRequest } from './hint-worker'
import type { HintResult } from './hints'

export function requestHint(
  request: HintRequest,
  receive: (result: HintResult) => void,
  startWorker = () => new Worker(new URL('./hint-worker.ts', import.meta.url), { type: 'module' }),
): () => void {
  let worker: Worker
  try {
    worker = startWorker()
  } catch {
    queueMicrotask(() => { if (!cancelled) receive({ kind: 'inconclusive' }) })
    let cancelled = false
    return () => { cancelled = true }
  }
  let pending = true
  const cancel = () => {
    pending = false
    worker.terminate()
  }
  const finish = (result: HintResult) => {
    if (!pending) return
    cancel()
    receive(result)
  }
  worker.onmessage = event => finish(event.data as HintResult)
  worker.onerror = () => finish({ kind: 'inconclusive' })
  worker.postMessage(request)
  return cancel
}
