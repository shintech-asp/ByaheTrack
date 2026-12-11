import { Network } from '@capacitor/network'
import { useEffect, useState } from 'react'
import { NavLink, Outlet, useLocation, useNavigate } from 'react-router-dom'
import { resetDemo } from '../data/db'
import type { Key } from '../i18n/dict'
import Icon, { type IconName } from './Icon'
import { useDesktop } from '../lib/useDesktop'
import { ROLE_HOME, useSession, useT } from '../session'
import type { Role } from '../types'

const ROLES: { role: Role; key: Key }[] = [
  { role: 'commuter', key: 'roleCommuter' },
  { role: 'driver', key: 'roleDriver' },
  { role: 'operator', key: 'roleOperator' },
  { role: 'contributor', key: 'roleContributor' },
  { role: 'moderator', key: 'roleModerator' },
]

const NAV: Record<Role, { to: string; key: Key; icon: IconName; end?: boolean; desktopOnly?: boolean }[]> = {
  commuter: [
    { to: '/', key: 'navMap', end: true, icon: 'map' },
    { to: '/lrt', key: 'navLrt', icon: 'train' },
    { to: '/report', key: 'navReport', icon: 'flag' },
  ],
  driver: [
    { to: '/driver', key: 'navTrip', end: true, icon: 'nav' },
    { to: '/driver/join', key: 'navJoin', icon: 'userPlus' },
  ],
  operator: [
    { to: '/operator', key: 'navOverview', end: true, icon: 'grid' },
    { to: '/operator/drivers', key: 'navDrivers', icon: 'users' },
    { to: '/operator/vehicles', key: 'navVehicles', icon: 'bus' },
    { to: '/operator/routes', key: 'navRoutes', icon: 'route' },
    { to: '/operator/fleet', key: 'navFleet', icon: 'radar' },
    { to: '/operator/staff', key: 'navStaff', icon: 'shield', desktopOnly: true },
    { to: '/operator/activity', key: 'navActivity', icon: 'clock', desktopOnly: true },
  ],
  contributor: [
    { to: '/builder', key: 'navMyRoutes', end: true, icon: 'route' },
    { to: '/builder/new', key: 'navNewRoute', icon: 'plus' },
  ],
  moderator: [{ to: '/moderator', key: 'roleModerator', end: true, icon: 'shield' }],
}

function OfflineBanner() {
  const t = useT()
  const [online, setOnline] = useState(navigator.onLine)
  useEffect(() => {
    let cancelled = false
    let remove: (() => void) | undefined
    Network.getStatus().then((s) => !cancelled && setOnline(s.connected))
    Network.addListener('networkStatusChange', (s) => setOnline(s.connected)).then((h) => {
      if (cancelled) h.remove()
      else remove = () => h.remove()
    })
    return () => {
      cancelled = true
      remove?.()
    }
  }, [])
  if (online) return null
  return (
    <div className="offline" role="status">
      {t('offline')}
    </div>
  )
}

export default function Layout() {
  const { session, update } = useSession()
  const t = useT()
  const nav = useNavigate()
  const { pathname } = useLocation()
  useEffect(() => {
    document.documentElement.lang = session.lang === 'fil' ? 'fil' : 'en'
  }, [session.lang])
  const wide = /^\/(operator|builder|moderator)/.test(pathname)
  const desktop = useDesktop()

  const navEl = (
    <nav className="bottomnav" aria-label="Main">
      {NAV[session.role]
        .filter((n) => !n.desktopOnly)
        .map((n) => (
          <NavLink key={n.to} to={n.to} end={n.end} title={t(n.key)} className={({ isActive }) => (isActive ? 'active' : '')}>
            <Icon name={n.icon} />
            <span>{t(n.key)}</span>
          </NavLink>
        ))}
    </nav>
  )

  const mapPage = pathname === '/' && session.role === 'commuter'
  if (desktop)
    return (
      <div className="dshell">
        <a className="skip" href="#main">
          {t('skip')}
        </a>
        <aside className="sidebar">
          <strong className="logo">
            <span className="logo-mark" aria-hidden="true">
              <Icon name="nav" size={16} />
            </span>
            {t('appName')}
          </strong>
          <nav className="sidenav" aria-label="Main">
            {NAV[session.role].map((n) => (
              <NavLink key={n.to} to={n.to} end={n.end} className={({ isActive }) => (isActive ? 'active' : '')}>
                <Icon name={n.icon} />
                <span>{t(n.key)}</span>
              </NavLink>
            ))}
          </nav>
          <div className="side-foot">
            <label className="side-field">
              <span>{t('demoRole')}</span>
              <select
                id="role"
                value={session.role}
                onChange={(e) => {
                  const role = e.target.value as Role
                  update({ role })
                  nav(ROLE_HOME[role])
                }}
              >
                {ROLES.map((r) => (
                  <option key={r.role} value={r.role}>
                    {t(r.key)}
                  </option>
                ))}
              </select>
            </label>
            <div className="lang-seg" role="group" aria-label={t('language')}>
              <button
                className={session.lang === 'en' ? 'on' : ''}
                aria-pressed={session.lang === 'en'}
                aria-label="English"
                lang="en"
                onClick={() => update({ lang: 'en' })}
              >
                EN
              </button>
              <button
                className={session.lang === 'fil' ? 'on' : ''}
                aria-pressed={session.lang === 'fil'}
                aria-label="Filipino"
                lang="fil"
                onClick={() => update({ lang: 'fil' })}
              >
                FIL
              </button>
            </div>
            <p className="side-note">{t('sampleNote')}</p>
            <button
              className="link"
              onClick={() => {
                if (window.confirm(t('resetConfirm'))) {
                  resetDemo()
                  update({ operatorId: 'op-coop', driverId: 'drv-1' })
                }
              }}
            >
              {t('resetDemo')}
            </button>
          </div>
        </aside>
        <div className="dmain">
          <OfflineBanner />
          <main id="main" className={mapPage ? 'main-map' : ''}>
            <Outlet />
          </main>
        </div>
      </div>
    )

  return (
    <div className={`shell${wide ? ' wide' : ''}`}>
      <a className="skip" href="#main">
        {t('skip')}
      </a>
      <header className="topbar">
        <strong className="logo">
          <span className="logo-mark" aria-hidden="true">
            <Icon name="nav" size={16} />
          </span>
          {t('appName')}
        </strong>
        <div className="topbar-controls">
          <label className="sr-only" htmlFor="role">
            {t('demoRole')}
          </label>
          <select
            id="role"
            value={session.role}
            onChange={(e) => {
              const role = e.target.value as Role
              update({ role })
              nav(ROLE_HOME[role])
            }}
          >
            {ROLES.map((r) => (
              <option key={r.role} value={r.role}>
                {t(r.key)}
              </option>
            ))}
          </select>
          <button className="btn small" onClick={() => update({ lang: session.lang === 'en' ? 'fil' : 'en' })} aria-label={t('language')}>
            {session.lang === 'en' ? 'EN' : 'FIL'}
          </button>
        </div>
      </header>
      <OfflineBanner />
      <main id="main">
        <Outlet />
        <footer className="foot">
          <p>{t('sampleNote')}</p>
          <button
            className="link"
            onClick={() => {
              if (window.confirm(t('resetConfirm'))) {
                resetDemo()
                update({ operatorId: 'op-coop', driverId: 'drv-1' })
              }
            }}
          >
            {t('resetDemo')}
          </button>
        </footer>
      </main>
      {navEl}
    </div>
  )
}
