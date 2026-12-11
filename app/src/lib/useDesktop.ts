import { useSyncExternalStore } from 'react'

const media = typeof window === 'undefined' ? undefined : window.matchMedia('(min-width: 1024px)')

function subscribe(cb: () => void) {
  media?.addEventListener('change', cb)
  return () => media?.removeEventListener('change', cb)
}
const getSnapshot = () => media?.matches ?? false

/** True on laptop and desktop screens, where the app uses its wide layout instead of the phone layout. */
export function useDesktop(): boolean {
  return useSyncExternalStore(subscribe, getSnapshot, () => false)
}
