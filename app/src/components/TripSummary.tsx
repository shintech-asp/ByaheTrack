import type { Key } from '../i18n/dict'
import { useT } from '../session'
import type { SeatStatus, TripSummary } from '../types'
import { Card, KindBadge } from './ui'

const SEATS: { s: SeatStatus; key: Key; color: string }[] = [
  { s: 'empty', key: 'seatEmpty', color: '#17692e' },
  { s: 'filling', key: 'seatFilling', color: '#c98a00' },
  { s: 'full', key: 'seatFull', color: '#b3261e' },
]

export function useDuration() {
  const t = useT()
  return (ms: number) => (ms < 60_000 ? t('tsLess') : t('tsMinutes', { n: Math.round(ms / 60_000) }))
}

/** End-of-trip recap: time, distance, stops passed and how the seats looked during the trip. */
export function TripSummaryCard({ s }: { s: TripSummary }) {
  const t = useT()
  const dur = useDuration()
  const total = Math.max(1, s.seatMs.empty + s.seatMs.filling + s.seatMs.full)
  const stats = [
    { label: t('tsDuration'), value: dur(s.movingMs) },
    { label: t('tsDistance'), value: t('tsKm', { n: s.km.toFixed(1) }) },
    { label: t('tsStops'), value: t('tsOf', { a: s.stopsPassed, b: s.stopsTotal }) },
    { label: t('tsPaused'), value: s.pausedMs < 1000 ? '—' : dur(s.pausedMs) },
  ]
  return (
    <Card className="summary">
      <p className="ok" role="status">
        {t('tsDone')}
      </p>
      <div className="row between wrap">
        <h2>{t('tsTitle')}</h2>
        <KindBadge kind={s.kind} />
      </div>
      <p className="muted">
        {s.routeCode} · {s.routeName}
      </p>
      <dl className="ts-grid">
        {stats.map((x) => (
          <div key={x.label}>
            <dt>{x.label}</dt>
            <dd>{x.value}</dd>
          </div>
        ))}
      </dl>
      <h3>{t('tsSeat')}</h3>
      <div className="seatbar" role="img" aria-label={SEATS.map((x) => `${t(x.key)} ${Math.round((s.seatMs[x.s] / total) * 100)}%`).join(', ')}>
        {SEATS.map((x) => s.seatMs[x.s] > 0 && <span key={x.s} style={{ flex: s.seatMs[x.s], background: x.color }} />)}
      </div>
      <ul className="plain seatlegend">
        {SEATS.filter((x) => s.seatMs[x.s] > 0).map((x) => (
          <li key={x.s}>
            <span className="dotc" style={{ background: x.color }} aria-hidden="true" />
            {t(x.key)} <strong>{Math.round((s.seatMs[x.s] / total) * 100)}%</strong>
          </li>
        ))}
      </ul>
      <small className="muted">{t('tsNote')}</small>
    </Card>
  )
}

export function RecentTrips({ items }: { items: TripSummary[] }) {
  const t = useT()
  const dur = useDuration()
  return (
    <Card>
      <h2>{t('tsRecent')}</h2>
      {items.length === 0 && <p className="muted">{t('tsNone')}</p>}
      <ul className="plain list">
        {items.slice(0, 5).map((s) => (
          <li key={s.id}>
            <div className="row between wrap">
              <strong>
                {s.routeCode} · {s.plate}
              </strong>
              <span className="muted">
                {dur(s.movingMs)} · {t('tsKm', { n: s.km.toFixed(1) })}
              </span>
            </div>
            <small className="muted">{new Date(s.endedAt).toLocaleString()}</small>
          </li>
        ))}
      </ul>
    </Card>
  )
}
