import { useMemo, useState } from 'react'
import { Link, useNavigate, useParams, useSearchParams } from 'react-router-dom'
import * as api from '../../api'
import { ageSeconds, etaMinutes, freshness, useLive } from '../../api/live'
import { useAsync } from '../../api/useAsync'
import FlagDialog from '../../components/FlagDialog'
import MapView, { hasToken, type MapLine, type MapPin } from '../../components/MapView'
import { AvailabilityBadge, Card, ErrorState, KIND_COLOR, KIND_GLYPH, KindBadge, Loading, SeatBadge, VerificationChip, ageText } from '../../components/ui'
import { RatingBadge } from '../../components/Reviews'
import { useT } from '../../session'

export default function Ride() {
  const t = useT()
  const { routeId = '' } = useParams()
  const nav = useNavigate()
  const [params] = useSearchParams()
  const route = useAsync(() => api.getRoute(routeId), [routeId])
  const places = useAsync(() => api.listPlaces(), [])
  const live = useLive()
  const [flagOpen, setFlagOpen] = useState(false)

  const r = route.data
  const fromParam = params.get('from')
  const toParam = params.get('to')
  const boardId = (fromParam && r?.stops.some((s) => s.placeId === fromParam) ? fromParam : r?.stops[0]?.placeId) ?? ''
  const alightId = (toParam && r?.stops.some((s) => s.placeId === toParam) ? toParam : r?.stops[r.stops.length - 1]?.placeId) ?? ''
  const stats = useAsync(() => api.reviewStats([routeId]), [routeId])
  const availability = useAsync(() => (boardId ? api.getAvailability(routeId, boardId) : Promise.resolve(undefined)), [routeId, boardId])

  const fit = useMemo(() => r?.path ?? [], [r])
  if (route.error || places.error) return <ErrorState onRetry={route.reload} />
  if (!r || !places.data) return <Loading />

  const place = (id: string) => places.data!.find((p) => p.id === id)
  const ai = r.stops.findIndex((s) => s.placeId === boardId)
  const bi = r.stops.findIndex((s) => s.placeId === alightId)
  const dir: 1 | -1 = bi >= ai ? 1 : -1
  const boardStop = r.stops[ai]
  const alightStop = r.stops[bi]
  const lo = Math.min(boardStop.fraction, alightStop.fraction)
  const hi = Math.max(boardStop.fraction, alightStop.fraction)
  const turns = r.turns.filter((x) => x.fraction >= lo && x.fraction <= hi)
  const orderedTurns = dir === 1 ? turns : [...turns].reverse()

  const now = Date.now()
  // With a trip (from and to), only vehicles travelling toward the destination are shown.
  const hasTrip = !!(fromParam && toParam)
  const vehicles = live.filter((v) => v.routeId === r.id && freshness(v, now) !== 'hidden' && (!hasTrip || r.isLoop || v.dir === dir))
  const fare = Math.round(r.minFare + (r.maxFare - r.minFare) * (hi - lo))

  const lines: MapLine[] = [{ id: 'ride', coords: r.path, color: KIND_COLOR[r.kind], width: 5 }]
  const pins: MapPin[] = [
    ...r.stops.map<MapPin>((s) => {
      const p = place(s.placeId)
      return {
        id: `st-${s.placeId}`,
        lng: p?.lng ?? 0,
        lat: p?.lat ?? 0,
        glyph: s.placeId === boardId ? 'A' : s.placeId === alightId ? 'B' : '•',
        label: p?.name ?? '',
        size: 'sm',
        color: '#fff',
      }
    }),
    ...r.turns.map<MapPin>((x, i) => ({ id: `tn-${i}`, lng: x.lng, lat: x.lat, glyph: '↰', label: x.label, size: 'sm', color: '#ffe9a8' })),
    ...vehicles.map<MapPin>((v) => ({
      id: v.vehicleId,
      lng: v.lng,
      lat: v.lat,
      glyph: KIND_GLYPH[v.kind],
      label: t('liveVehicles'),
      color: '#fff',
      faded: freshness(v, now) === 'stale',
    })),
  ]

  return (
    <>
      <button className="link" onClick={() => nav(-1)}>
        ← {t('back')}
      </button>
      <h1>
        {r.code} · {r.name}
      </h1>
      <div className="row wrap">
        <KindBadge kind={r.kind} />
        <VerificationChip v={r.verification} />
        {r.isLoop && <span className="chip">{t('loopRoute')}</span>}
      </div>

      {!hasToken && <p className="notice">{t('mapNoToken')}</p>}
      <MapView label={r.name} lines={lines} pins={pins} fit={fit} fitKey={r.id} height="36dvh" />

      <Link className="card option" to={`/reviews?legs=${r.id}:${boardId}:${alightId}`}>
        <div className="row between">
          <strong>{t('reviewsTitle')}</strong>
          <RatingBadge stats={stats.data?.[r.id]} />
        </div>
        <span className="muted">{t('tapForReviews')}</span>
      </Link>

      <Card>
        <h2>{t('stepsTitle')}</h2>
        <ol className="steps">
          <li>{t('stepBoard', { place: place(boardId)?.name ?? '' })}</li>
          {orderedTurns.map((x, i) => (
            <li key={i}>{t('stepTurn', { label: x.label })}</li>
          ))}
          <li>{t('stepRide', { n: Math.abs(bi - ai) })}</li>
          <li>{t('stepAlight', { place: place(alightId)?.name ?? '' })}</li>
        </ol>
        <p>
          <strong>
            {t('fare')}: ₱{fare}
          </strong>{' '}
          · {t('minutesShort', { n: Math.max(1, Math.abs(alightStop.minutes - boardStop.minutes)) })}
        </p>
        <p className="muted">
          {t('hours')}: {t('lastTrips', { a: r.firstTrip, b: r.lastTrip })} · {t('every', { n: r.frequencyMin })}
        </p>
      </Card>

      <Card>
        <h2>{t('liveVehicles')}</h2>
        {availability.data && (
          <div className="row wrap">
            <AvailabilityBadge
              level={
                vehicles.length
                  ? vehicles.some((v) => v.seat === 'empty')
                    ? 'many'
                    : vehicles.some((v) => v.seat === 'filling')
                      ? 'few'
                      : 'none'
                  : availability.data.level
              }
            />
            <span className="muted">
              {vehicles.length ? t('availLive') : availability.data.source === 'reports' ? t('availReports', { n: availability.data.reportCount }) : ''}
            </span>
          </div>
        )}
        {hasTrip && <p className="muted">{t('showingToward', { place: place(alightId)?.name ?? '' })}</p>}
        {vehicles.length === 0 && <p className="muted">{hasTrip ? t('noneHeading', { place: place(alightId)?.name ?? '' }) : t('noLive')}</p>}
        <ul className="plain list">
          {vehicles.map((v) => {
            const eta = etaMinutes(v, r, boardStop.fraction, dir)
            const stale = freshness(v, now) === 'stale'
            return (
              <li key={v.vehicleId} className={stale ? 'faded' : ''}>
                <div className="row between wrap">
                  <SeatBadge seat={v.seat} />
                  <span>{t('eta', { n: eta })}</span>
                </div>
                <small className={stale ? 'warn' : 'muted'}>{stale ? t('staleNote') : ageText(ageSeconds(v, now), t)}</small>
              </li>
            )
          })}
        </ul>
      </Card>

      <div className="row wrap">
        <Link className="btn primary" to={`/report?route=${r.id}&place=${boardId}`}>
          {t('reportRide')}
        </Link>
        <button className="btn" onClick={() => setFlagOpen(true)}>
          {t('flagError')}
        </button>
      </div>
      {flagOpen && <FlagDialog targetType="route" targetId={r.id} onClose={() => setFlagOpen(false)} />}
    </>
  )
}
