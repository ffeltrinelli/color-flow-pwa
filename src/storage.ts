import { isRecord } from './level'
import { readSave } from './progress'
import type { Save } from './progress'

export const databaseName = 'color-flow'
export const storeName = 'progress'
export const saveKey = 'campaign'

export async function openProgress(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    const request = indexedDB.open(databaseName, 1)
    request.onupgradeneeded = () => request.result.createObjectStore(storeName)
    request.onerror = () => reject(new Error('Could not open game storage.'))
    request.onblocked = () => reject(new Error('Close other Color Flow windows and retry.'))
    request.onsuccess = () => {
      request.result.onversionchange = () => request.result.close()
      resolve(request.result)
    }
  })
}

export function loadProgress(database: IDBDatabase): Promise<Save | undefined> {
  return new Promise((resolve, reject) => {
    const request = database.transaction(storeName).objectStore(storeName).get(saveKey)
    request.onerror = () => reject(new Error('Could not read game storage.'))
    request.onsuccess = () => {
      try {
        resolve(request.result === undefined ? undefined : readSave(request.result))
      } catch (error) {
        reject(error)
      }
    }
  })
}

// Compare revisions inside the write transaction so a stale tab cannot overwrite another.
export function writeProgress(database: IDBDatabase, save: Save, expected: number | null): Promise<Save> {
  return new Promise((resolve, reject) => {
    const transaction = database.transaction(storeName, 'readwrite')
    const store = transaction.objectStore(storeName)
    const next = { ...save, revision: (expected ?? -1) + 1 }
    let failure = 'Could not save your game. Try again.'
    transaction.onabort = () => reject(new Error(failure))
    transaction.oncomplete = () => resolve(next)
    const request = store.get(saveKey)
    request.onsuccess = () => {
      const current: unknown = request.result
      const matches = expected === null ? current === undefined
        : isRecord(current) && current.version === save.version && current.revision === expected
      if (!matches) {
        failure = 'The saved game changed in another window. Reopen Color Flow to continue.'
        transaction.abort()
        return
      }
      store.put(next, saveKey)
    }
  })
}
