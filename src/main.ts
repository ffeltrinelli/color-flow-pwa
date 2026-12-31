import './style.css'
import { Game } from './game'
import { prepareOffline } from './offline'
import { finalizeWin, newAttempt } from './progress'
import { loadProgress, openProgress, writeProgress } from './storage'
import { element } from './view'

const status = element('setup-status')
const retry = element<HTMLButtonElement>('setup-retry')
retry.addEventListener('click', () => void start())
void start()

async function start() {
  retry.hidden = true
  status.textContent = 'Preparing offline play…'
  let database: IDBDatabase | undefined
  try {
    if (await prepareOffline()) {
      status.textContent = 'Ready offline'
      await new Promise(resolve => setTimeout(resolve, 650))
    }
    database = await openProgress()
    const previous = await loadProgress(database)
    let save = previous ?? newAttempt(1)
    const settled = finalizeWin(save)
    if (!previous || settled !== previous) save = await writeProgress(database, settled, previous?.revision ?? null)
    new Game(database, save)
  } catch (error) {
    database?.close()
    status.textContent = error instanceof Error ? error.message : 'Color Flow could not start.'
    retry.hidden = false
    retry.focus()
  }
}
