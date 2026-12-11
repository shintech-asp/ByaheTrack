import * as api from '../../api'
import { ageSeconds, freshness, useLive } from '../../api/live'
import { useAsync } from '../../api/useAsync'
import MapView, { hasToken, type MapLine, type MapPin } from '../../components/MapView'
import { Card, EmptyState, ErrorState, KIND_COLOR, KIND_GLYPH, Loading, PageHead, SeatBadge, ageText, kindLabel } from '../../components/ui'
import { useDesktop } from '../../lib/useDesktop'
import { useT } from '../../session'
import { OperatorHeader, useOperator } from './useOperator'

export default function Fleet() {
  const t = useT()
  const desktop = useDesktop()
  const { ops, operator } = useOperator()
  const vehicles = useAsync(() => (operator ? api.listVehicles(operator.id) : Promise.resolve([])), [operator?.id])
  const routes = useAsync(() => api.listRoutes(), [])
  const live = useLive()

  if (ops.error) return <ErrorState onRetry={ops.reload} />
  if (!ops.data || !operator || !vehicles.data || !routes.data) return <Loading />

  const now = Date.now()
  const own = new Set(vehicles.data.map((v) => v.id))
  // The operator sees exact positions of its own vehicles only, including stale ones.
  const mine = live.filter((v) => own.has(v.vehicleId))
  const myRoutes = routes.data.filter((r) => mine.some((v) => v.routeId === r.id))
  const lines: MapLine[] = myRoutes.map((r) => ({ id: `f-${r.id}`, coords: r.path, color: KIND_COLOR[r.kind], opacity: 0.6, width: 4 }))
  const fit = (myRoutes.length ? myRoutes : routes.data).flatMap((r) => r.path).filter((_, i) => i % 3 === 0)
  const plate = (id: string) => vehicles.data!.find((v) => v.id === id)?.plate ?? id
  const pins: MapPin[] = mine.map((v) => ({
    id: v.vehicleId,
    lng: v.lng,
    lat: v.lat,
    glyph: KIND_GLYPH[v.kind],
    label: plate(v.vehicleId),
    color: '#fff',
    faded: freshness(v, now) !== 'fresh',
  }))

  return (
    <div className="console stack">
      <OperatorHeader operator={operator} operators={ops.data} />
      <PageHead title={t('fleetTitle')} sub={t('fleetCount', { n: mine.length, total: vehicles.data.length })} />
      {!hasToken && <p className="notice">{t('mapNoToken')}</p>}
      <div className="split fleet-split">
        <div className="split-main">
          <MapView
            label={t('fleetTitle')}
            lines={lines}
            pins={pins}
            fit={fit}
            fitKey={`fleet-${operator.id}-${myRoutes.length}`}
            height={desktop ? '68dvh' : '40dvh'}
          />
        </div>
        <Card className="split-side fleet-list">
          {mine.length === 0 && <EmptyState>{t('noFleet')}</EmptyState>}
          <ul className="plain list">
            {mine.map((v) => {
              const f = freshness(v, now)
              return (
                <li key={v.vehicleId} className={f !== 'fresh' ? 'faded' : ''}>
                  <div className="row between wrap">
                    <strong>
                      {KIND_GLYPH[v.kind]} {plate(v.vehicleId)} · {kindLabel(v.kind, t)}
                    </strong>
                    <SeatBadge seat={v.seat} />
                  </div>
                  <small className={f === 'fresh' ? 'muted' : 'warn'}>
                    {v.paused ? `${t('paused')} · ` : ''}
                    {f === 'fresh' ? ageText(ageSeconds(v, now), t) : t('staleNote')}
                  </small>
                </li>
              )
            })}
          </ul>
        </Card>
      </div>
    </div>
  )
}
