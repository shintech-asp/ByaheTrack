import { createContext, useCallback, useContext, useMemo, useState, type ReactNode } from 'react'
import { en, fil, type Key } from './i18n/dict'
import type { Lang, Role } from './types'

interface Session {
  role: Role
  lang: Lang
  operatorId: string
  driverId: string
}

const KEY = 'biyahetrack.session.v1'
const defaults: Session = { role: 'commuter', lang: 'en', operatorId: 'op-coop', driverId: 'drv-1' }

function load(): Session {
  try {
    const raw = localStorage.getItem(KEY)
    if (raw) return { ...defaults, ...(JSON.parse(raw) as Partial<Session>) }
  } catch {
    /* ignore corrupt storage */
  }
  return defaults
}

export const ROLE_HOME: Record<Role, string> = {
  commuter: '/',
  driver: '/driver',
  operator: '/operator',
  contributor: '/builder',
  moderator: '/moderator',
}

interface Ctx {
  session: Session
  update: (patch: Partial<Session>) => void
  t: (key: Key, vars?: Record<string, string | number>) => string
}

const SessionContext = createContext<Ctx | null>(null)

export function SessionProvider({ children }: { children: ReactNode }) {
  const [session, setSession] = useState<Session>(load)

  const update = useCallback((patch: Partial<Session>) => {
    setSession((s) => {
      const next = { ...s, ...patch }
      try {
        localStorage.setItem(KEY, JSON.stringify(next))
      } catch {
        /* storage may be blocked or full; the choice still applies for this visit */
      }
      return next
    })
  }, [])

  const t = useCallback(
    (key: Key, vars?: Record<string, string | number>) => {
      let s: string = (session.lang === 'fil' ? fil : en)[key]
      if (vars) for (const [k, v] of Object.entries(vars)) s = s.replaceAll(`{${k}}`, String(v))
      return s
    },
    [session.lang],
  )

  const value = useMemo(() => ({ session, update, t }), [session, update, t])
  return <SessionContext.Provider value={value}>{children}</SessionContext.Provider>
}

export function useSession(): Ctx {
  const ctx = useContext(SessionContext)
  if (!ctx) throw new Error('useSession must be used inside SessionProvider')
  return ctx
}

export function useT() {
  return useSession().t
}
