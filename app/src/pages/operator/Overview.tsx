import { Link } from 'react-router-dom'
import * as api from '../../api'
import { useLive } from '../../api/live'
import { useAsync } from '../../api/useAsync'
import Icon, { type IconName } from '../../components/Icon'
import { Card, ErrorState, Loading, PageHead } from '../../components/ui'
import type { Key } from '../../i18n/dict'
import { useT } from '../../session'
import type { SeatStatus } from '../../types'
import { OperatorHeader, useOperator } from './useOperator'

const SEATS: { s: SeatStatus; key: Key; color: string }[] = [
  { s: 'empty', key: 'seatEmpty', color: '#17692e' },
  { s: 'filling', key: 'seatFilling', color: '#c98a00' },
  { s: 'full', key: 'seatFull', color: '#b3261e' },
]

export default function Overview() {
  const t = useT()
  const { ops, operator } = useOperator()
  const live = useLive()
  const drivers = useAsync(() => (operator ? api.listDrivers(operator.id) : Promise.resolve([])), [operator?.id])
  const vehicles = useAsync(() => (operator ? api.listVehicles(operator.id) : Promise.resolve([])), [operator?.id])
  const routes = useAsync(() => (operator ? api.listOperatorRoutes(operator.id) : Promise.resolve([])), [operator?.id])
  const attention = useAsync(() => (operator ? api.getAttention(operator.id) : Promise.resolve(null)), [operator?.id])

  if (ops.error) return <ErrorState onRetry={ops.reload} />
  if (!ops.data || !operator || !drivers.data || !vehicles.data || !routes.data || !attention.data) return <Loading />

  const ids = new Set(vehicles.data.map((v) => v.id))
  const mine = live.filter((v) => ids.has(v.vehicleId))
  const stats: { label: string; value: number; icon: IconName; to: string }[] = [
    { label: t('statDrivers'), value: drivers.data.filter((d) => d.status === 'active').length, icon: 'users', to: '/operator/drivers' },
    { label: t('statVehicles'), value: vehicles.data.length, icon: 'bus', to: '/operator/vehicles' },
    { label: t('statLive'), value: mine.length, icon: 'radar', to: '/operator/fleet' },
    { label: t('statRoutes'), value: routes.data.length, icon: 'route', to: '/operator/routes' },
  ]
  const counts = SEATS.map((x) => ({ ...x, n: mine.filter((v) => v.seat === x.s).length }))
  const a = attention.data
  const items = [
    a.pendingVehicles > 0 && { to: '/operator/vehicles', text: t('attPendingVehicles', { n: a.pendingVehicles }) },
    a.requests > 0 && { to: '/operator/drivers', text: t('attRequests', { n: a.requests }) },
    a.invites > 0 && { to: '/operator/drivers', text: t('attInvites', { n: a.invites }) },
    a.unassigned > 0 && { to: '/operator/vehicles', text: t('attUnassigned', { n: a.unassigned }) },
  ].filter(Boolean) as { to: string; text: string }[]

  return (
    <div className="console stack">
      <OperatorHeader operator={operator} operators={ops.data} />
      <PageHead
        title={operator.name}
        sub={`${operator.region} · ${operator.status === 'verified' ? t('verifiedTitle') : operator.status === 'suspended' ? t('suspendedTitle') : t('pendingTitle')}`}
      />
      <div className="stats">
        {stats.map((s) => (
          <Link key={s.label} to={s.to} className="card stat statlink">
            <span className="stat-icon" aria-hidden="true">
              <Icon name={s.icon} size={20} />
            </span>
            <strong>{s.value}</strong>
            <span>{s.label}</span>
          </Link>
        ))}
      </div>
      {operator.status !== 'verified' && <Card>{t('lockedUntilVerified')}</Card>}

      <div className="split cov-split">
        <Card>
          <h2>{t('dashSeatTitle')}</h2>
          {mine.length === 0 ? (
            <p className="muted">{t('dashNoLive')}</p>
          ) : (
            <>
              <div className="seatbar" role="img" aria-label={counts.map((c) => `${t(c.key)} ${c.n}`).join(', ')}>
                {counts.map((c) => c.n > 0 && <span key={c.s} style={{ flex: c.n, background: c.color }} />)}
              </div>
              <ul className="plain seatlegend">
                {counts.map((c) => (
                  <li key={c.s}>
                    <span className="dotc" style={{ background: c.color }} aria-hidden="true" />
                    {t(c.key)} <strong>{c.n}</strong>
                  </li>
                ))}
              </ul>
            </>
          )}
        </Card>
        <Card>
          <h2>{t('dashAttention')}</h2>
          {items.length === 0 && a.flags.length === 0 && <p className="ok">{t('dashAllClear')}</p>}
          <ul className="plain list">
            {items.map((i) => (
              <li key={i.text}>
                <Link to={i.to}>{i.text}</Link>
              </li>
            ))}
          </ul>
          {a.flags.length > 0 && (
            <>
              <h3>{t('dashFlagged')}</h3>
              <ul className="plain list">
                {a.flags.map((f) => (
                  <li key={f.id}>
                    <strong>{f.target}</strong> · {f.reason}
                    <br />
                    <small className="muted">{f.details}</small>
                  </li>
                ))}
              </ul>
            </>
          )}
        </Card>
      </div>

      <div className="row wrap quicklinks">
        <Link className="btn" to="/operator/staff">
          {t('navStaff')}
        </Link>
        <Link className="btn" to="/operator/activity">
          {t('navActivity')}
        </Link>
      </div>
    </div>
  )
}
