import { useEffect, useState } from 'react'
import { Link } from 'react-router-dom'
import * as api from '../../api'
import { useAsync } from '../../api/useAsync'
import { RecentTrips, TripSummaryCard } from '../../components/TripSummary'
import { Card, EmptyState, ErrorState, KindBadge, Loading, PageHead, SeatBadge } from '../../components/ui'
import { useSession, useT } from '../../session'
import type { SeatStatus, TripSummary } from '../../types'

export default function DriverHome() {
  const t = useT()
  const { session, update } = useSession()
  const drivers = useAsync(() => api.listDrivers_all(), [])
  // If the selected driver was deactivated, fall back to the first active one.
  const driverId = drivers.data?.find((d) => d.id === session.driverId)?.id ?? drivers.data?.[0]?.id ?? session.driverId
  const ctx = useAsync(() => api.getDriverContext(driverId), [driverId])
  useEffect(() => {
    if (drivers.data && driverId !== session.driverId) update({ driverId })
  }, [drivers.data, driverId, session.driverId, update])
  const [summary, setSummary] = useState<TripSummary | null>(null)
  const history = useAsync(() => api.listTripSummaries(driverId), [driverId])
  const [busy, setBusy] = useState(false)

  if (ctx.error) return <ErrorState onRetry={ctx.reload} />
  if (!ctx.data || !drivers.data) return <Loading />
  const { driver, operator, vehicle, route, trip } = ctx.data

  async function run(fn: () => Promise<void>) {
    setBusy(true)
    try {
      await fn()
    } finally {
      setBusy(false)
    }
  }

  const picker = (
    <div className="opbar">
      <label className="opbar-pick">
        <span>{t('demoDriver')}</span>
        <select value={driverId} onChange={(e) => update({ driverId: e.target.value })}>
          {drivers.data.map((d) => (
            <option key={d.id} value={d.id}>
              {d.name}
            </option>
          ))}
        </select>
      </label>
    </div>
  )

  // Consent comes first (D3): required before the first trip.
  if (!driver.consentAt) {
    return (
      <div className="narrow stack">
        {picker}
        <PageHead title={t('consentTitle')} />
        <Card>
          <ul className="consent">
            <li>{t('consentItem1')}</li>
            <li>{t('consentItem2')}</li>
            <li>{t('consentItem3')}</li>
            <li>{t('consentItem4')}</li>
          </ul>
          <button className="btn primary block" disabled={busy} onClick={() => run(() => api.giveConsent(driver.id))}>
            {t('consentAccept')}
          </button>
        </Card>
      </div>
    )
  }

  const seats: { s: SeatStatus; label: string }[] = [
    { s: 'empty', label: t('seatEmpty') },
    { s: 'filling', label: t('seatFilling') },
    { s: 'full', label: t('seatFull') },
  ]

  return (
    <div className="narrow stack">
      {picker}
      <PageHead title={t('driverTitle')} sub={`${driver.name} · ${operator.name}`} />

      {!vehicle ? (
        <EmptyState>{t('noVehicle')}</EmptyState>
      ) : (
        <>
          <Card>
            <h2>{t('assignedVehicle')}</h2>
            <div className="row wrap">
              <KindBadge kind={vehicle.kind} />
              <span className="chip">
                {t('plate')}: {vehicle.plate}
              </span>
            </div>
            {route && (
              <p>
                {t('assignedRoute')}: {route.code} · {route.name}
              </p>
            )}
            {vehicle.status !== 'approved' && <p className="warn">{t('vehicleNotApproved')}</p>}
          </Card>

          {trip ? (
            <Card className={trip.paused ? '' : 'sharing'}>
              <p className="share-indicator" role="status">
                <span className="dot" aria-hidden="true" /> {trip.paused ? t('sharingPaused') : t('sharingNow')}
              </p>
              <p className="muted">{t('simulatedGps')}</p>
              <h2>{t('setSeat')}</h2>
              <div className="seat-buttons" role="group" aria-label={t('setSeat')}>
                {seats.map((x) => (
                  <button
                    key={x.s}
                    className={`seatbtn seat-${x.s}${trip.seat === x.s ? ' on' : ''}`}
                    aria-pressed={trip.seat === x.s}
                    onClick={() => api.patchTrip(vehicle.id, { seat: x.s })}
                  >
                    {x.label}
                  </button>
                ))}
              </div>
              <p>
                <SeatBadge seat={trip.seat} />
              </p>
              <div className="row">
                <button className="btn" disabled={busy} onClick={() => api.patchTrip(vehicle.id, { paused: !trip.paused })}>
                  {trip.paused ? t('resumeTrip') : t('pauseTrip')}
                </button>
                <button
                  className="btn danger"
                  disabled={busy}
                  onClick={() =>
                    run(async () => {
                      {
                        const res = await api.endTrip(vehicle.id)
                        setSummary((prev) => res ?? prev)
                      }
                    })
                  }
                >
                  {t('endTrip')}
                </button>
              </div>
            </Card>
          ) : (
            <Card>
              <p>{t('notSharing')}</p>

              <button
                className="btn primary block big"
                disabled={busy || vehicle.status !== 'approved'}
                onClick={() =>
                  run(async () => {
                    setSummary(null)
                    await api.startTrip(vehicle.id, driver.id)
                  })
                }
              >
                {t('startTrip')}
              </button>
            </Card>
          )}
          {!trip && summary && summary.driverId === driver.id && <TripSummaryCard s={summary} />}
          {!trip && <RecentTrips items={(history.data ?? []).filter((x) => x.id !== summary?.id)} />}
        </>
      )}
      <p>
        <Link to="/driver/join">{t('joinTitle')}</Link>
      </p>
    </div>
  )
}
