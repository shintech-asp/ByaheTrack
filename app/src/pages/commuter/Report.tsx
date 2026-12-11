import { useState, type FormEvent } from 'react'
import { useSearchParams } from 'react-router-dom'
import * as api from '../../api'
import { useAsync } from '../../api/useAsync'
import { Card, ErrorState, Loading, kindLabel } from '../../components/ui'
import { useT } from '../../session'
import type { Report, SeatStatus } from '../../types'

export default function ReportPage() {
  const t = useT()
  const [params] = useSearchParams()
  const routes = useAsync(() => api.listRoutes(), [])
  const places = useAsync(() => api.listPlaces(), [])
  const [routeId, setRouteId] = useState(params.get('route') ?? '')
  const [placeId, setPlaceId] = useState(params.get('place') ?? '')
  const [queue, setQueue] = useState<Report['queue']>('short')
  const [seat, setSeat] = useState<SeatStatus | 'none'>('empty')
  const [departure, setDeparture] = useState('5')
  const [far, setFar] = useState(false)
  const [status, setStatus] = useState<'idle' | 'busy' | 'ok' | 'far' | 'error'>('idle')

  if (routes.error || places.error) return <ErrorState onRetry={routes.reload} />
  if (!routes.data || !places.data) return <Loading />

  const route = routes.data.find((r) => r.id === routeId) ?? routes.data[0]
  const stops = route.stops
  const activePlace = stops.some((s) => s.placeId === placeId) ? placeId : stops[0].placeId
  const placeName = places.data.find((p) => p.id === activePlace)?.name ?? ''
  const distance = far ? 1250 : 120

  function changed<T>(set: (v: T) => void) {
    return (v: T) => {
      set(v)
      setStatus('idle')
    }
  }

  async function submit(e: FormEvent) {
    e.preventDefault()
    setStatus('busy')
    try {
      await api.submitReport({ routeId: route.id, placeId: activePlace, seat, queue, departureMin: Number(departure) || undefined, distanceM: distance })
      setStatus('ok')
    } catch (err) {
      setStatus(err instanceof Error && err.message === 'too-far' ? 'far' : 'error')
    }
  }

  return (
    <form onSubmit={submit}>
      <h1>{t('reportTitle')}</h1>
      <Card>
        <label className="field">
          <span>{t('reportRoute')}</span>
          <select value={route.id} onChange={(e) => changed(setRouteId)(e.target.value)}>
            {routes.data.map((r) => (
              <option key={r.id} value={r.id}>
                {kindLabel(r.kind, t)} · {r.code} · {r.name}
              </option>
            ))}
          </select>
        </label>
        <label className="field">
          <span>{t('reportPlace')}</span>
          <select value={activePlace} onChange={(e) => changed(setPlaceId)(e.target.value)}>
            {stops.map((s) => (
              <option key={s.placeId} value={s.placeId}>
                {places.data!.find((p) => p.id === s.placeId)?.name}
              </option>
            ))}
          </select>
        </label>
        <p className={distance > api.REPORT_RADIUS_M ? 'warn' : 'ok'} role="status">
          {distance > api.REPORT_RADIUS_M ? t('locationFar', { m: distance, place: placeName }) : t('locationOk', { m: distance, place: placeName })}
        </p>
        <label className="check">
          <input type="checkbox" checked={far} onChange={(e) => changed(setFar)(e.target.checked)} /> {t('simulateFar')}
        </label>
      </Card>

      <Card>
        <fieldset>
          <legend>{t('queueLevel')}</legend>
          {(['none', 'short', 'long'] as const).map((q) => (
            <label key={q} className="radio">
              <input type="radio" name="queue" checked={queue === q} onChange={() => setQueue(q)} />{' '}
              {q === 'none' ? t('queueNone') : q === 'short' ? t('queueShort') : t('queueLong')}
            </label>
          ))}
        </fieldset>
        <fieldset>
          <legend>{t('seatStatusLabel')}</legend>
          {(['empty', 'filling', 'full', 'none'] as const).map((s) => (
            <label key={s} className="radio">
              <input type="radio" name="seat" checked={seat === s} onChange={() => setSeat(s)} />{' '}
              {s === 'empty' ? t('seatEmpty') : s === 'filling' ? t('seatFilling') : s === 'full' ? t('seatFull') : t('seatNone')}
            </label>
          ))}
        </fieldset>
        <label className="field">
          <span>{t('departureIn')}</span>
          <input type="number" min={0} max={120} value={departure} onChange={(e) => setDeparture(e.target.value)} inputMode="numeric" />
        </label>
      </Card>

      <button className="btn primary block" disabled={status === 'busy'}>
        {t('submitReport')}
      </button>
      {status === 'ok' && (
        <p className="ok" role="status">
          {t('reportThanks')}
        </p>
      )}
      {status === 'error' && (
        <p className="warn" role="alert">
          {t('errorBody')}
        </p>
      )}
      {status === 'far' && (
        <p className="warn" role="alert">
          {t('locationFar', { m: distance, place: placeName })}
        </p>
      )}
    </form>
  )
}
