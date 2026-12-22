import { getState, sync } from './store.ts'

const wait = (ms: number) => new Promise<void>((r) => setTimeout(r, ms))

/** Send and fetch the latest data, pick up a new version of the app if there is one, then reload. False if offline. */
export async function refresh(): Promise<boolean> {
  await sync()
  if (!getState().online) return false
  const update = async () => {
    const reg = await navigator.serviceWorker?.getRegistration()
    await reg?.update()
    const sw = reg?.installing ?? reg?.waiting
    if (sw && sw.state !== 'activated')
      await new Promise<void>((r) => sw.addEventListener('statechange', () => (sw.state === 'activated' || sw.state === 'redundant') && r()))
  }
  await Promise.race([update().catch(() => {}), wait(8000)])
  try { sessionStorage.setItem('ap.refreshed', '1') } catch { /* blocked */ }
  location.reload()
  return true
}
