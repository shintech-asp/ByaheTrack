import { useMemo, useState } from 'react'
import { useDesktop } from '../../lib/useDesktop'
import { Link, useNavigate } from 'react-router-dom'
import * as api from '../../api'
import { DEMO_LOCATION } from '../../api'
import type { LngLat, Route } from '../../types'
import { slicePath } from '../../lib/geo'
import { ageSeconds, freshness, useLive } from '../../api/live'
import { useAsync } from '../../api/useAsync'
import Icon from '../../components/Icon'
import MapView, { hasToken, type MapLine, type MapPin, type SignPin } from '../../components/MapView'
import { lightState, signsFor } from '../../data/signs'
import PlacePicker from '../../components/PlacePicker'
import { Card, ErrorState, KIND_COLOR, KIND_GLYPH, KindBadge, Loading, SeatBadge, VerificationChip, ageText, kindLabel } from '../../components/ui'
import { nearestPlaceId, planLegs } from '../../lib/trip'
import { useT } from '../../session'

// Keep the fitted routes clear of the floating search card (top) and the sheet (bottom).
const MAP_PADDING = { top: 210, bottom: 210, left: 40, right: 40 }
const LEVEL_KEY = { low: 'trafficLow', moderate: 'trafficModerate', heavy: 'trafficHeavy', severe: 'trafficSevere' } as const
const SIGN_KEY = { light: 'signLight', stop: 'signStop', yield: 'signYield', crossing: 'signCrossing', rail: 'signRail', school: 'signSchool' } as const
const LIGHT_KEY = { red: 'lightRed', yellow: 'lightYellow', green: 'lightGreen' } as const
const SEAT_KEY = { empty: 'seatEmpty', filling: 'seatFilling', full: 'seatFull' } as const
const SEAT_COLOR = { empty: '#1a9e5a', filling: '#e0a100', full: '#d23b3b' }
// On a wide screen the search panel sits on the left, so the map is fitted to the area to its right.
const DESKTOP_PADDING = { top: 70, bottom: 120, left: 500, right: 80 }
// With a vehicle selected the bottom sheet covers the lower part of the map.
const SHEET_PADDING = { top: 210, bottom: 330, left: 40, right: 40 }

export default function Home() {
  const t = useT()
  const nav = useNavigate()
  const places = useAsync(() => api.listPlaces(), [])
  const routes = useAsync(() => api.listRoutes(), [])
  const tricycles = useAsync(() => api.nearbyTricycles(), [])
  const live = useLive()
  const saved = useAsync(() => api.listSaved(), [])
  const recent = useAsync(() => api.listRecent(), [])
  const [saveOpen, setSaveOpen] = useState(false)
  const [from, setFromState] = useState(() => sessionStorage.getItem('bt.from') ?? 'me')
  const [to, setToState] = useState(() => sessionStorage.getItem('bt.to') ?? '')
  const setFrom = (v: string) => {
    sessionStorage.setItem('bt.from', v)
    setFromState(v)
  }
  const setTo = (v: string) => {
    sessionStorage.setItem('bt.to', v)
    setToState(v)
    setSaveOpen(false)
  }
  const [selected, setSelected] = useState<string>()
  const desktop = useDesktop()

  // Once a destination is chosen, only routes that serve the trip, and only vehicles
  // travelling the way you want to go, are shown.
  // Trips with transfers show the vehicles of every ride along the way.
  const fromId = from === 'me' ? nearestPlaceId(places.data ?? [], DEMO_LOCATION) : from
  const trip =
    routes.data && fromId && to
      ? [
          ...new Map(
            planLegs(routes.data, fromId, to).flatMap((it) =>
              it.map((l) => {
                const fa = l.route.stops.find((x) => x.placeId === l.fromPlaceId)?.fraction ?? 0
                const fb = l.route.stops.find((x) => x.placeId === l.toPlaceId)?.fraction ?? 1
                // Loops keep going round, so they are shown whole.
                return [`${l.route.id}:${l.dir}`, { id: l.route.id, dir: l.dir, fa, fb, loop: l.route.isLoop }] as const
              }),
            ),
          ).values(),
        ]
      : null
  const tripKey = trip ? trip.map((x) => `${x.id}:${x.dir}`).join(',') : ''

  const now = Date.now()
  const visible = live.filter(
    (v) =>
      freshness(v, now) !== 'hidden' &&
      (!trip || trip.some((x) => x.id === v.routeId && x.dir === v.dir && (x.loop || (x.dir === 1 ? v.frac <= x.fb : v.frac >= x.fb)))),
  )
  const sel = visible.find((v) => v.vehicleId === selected)
  const selRoute = routes.data?.find((r) => r.id === sel?.routeId)

  // When a vehicle is selected, its route is drawn bold with a white outline and the others fade back.
  const selRouteId = selRoute?.id
  const built = useMemo(() => signsFor(routes.data ?? []), [routes.data])
  const lines: MapLine[] = useMemo(() => {
    const all = (routes.data ?? []).filter((r) => !tripKey || tripKey.split(',').some((k) => k.startsWith(`${r.id}:`)))
    // With a trip, draw only the stretch you would ride (boarding stop to destination).
    const part = (r: Route) => {
      const x = trip?.find((t) => t.id === r.id)
      return x && !x.loop ? slicePath(r.path, x.fa, x.fb) : r.path
    }
    const others = all
      .filter((r) => r.id !== selRouteId)
      .map<MapLine>((r) => ({ id: `rt-${r.id}`, coords: part(r), color: KIND_COLOR[r.kind], opacity: selRouteId ? 0.18 : 0.8, width: 5 }))
    const chosen = all.find((r) => r.id === selRouteId)
    if (!chosen) return others
    return [
      ...others,
      // New layer ids (not the faded route's) so both draw above every other route layer.
      { id: `hl-${chosen.id}-outline`, coords: part(chosen), color: '#ffffff', opacity: 1, width: 12 },
      { id: `hl-${chosen.id}`, coords: part(chosen), color: KIND_COLOR[chosen.kind], opacity: 1, width: 7 },
    ]
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [routes.data, selRouteId, tripKey])
  const allFit = useMemo(() => (routes.data ?? []).flatMap((r) => r.path).filter((_, i) => i % 3 === 0), [routes.data])
  const tripFit = useMemo(
    () =>
      (routes.data ?? [])
        .filter((r) => tripKey.split(',').some((k) => k.startsWith(`${r.id}:`)))
        .flatMap((r) => {
          const x = trip?.find((t) => t.id === r.id)
          return x && !x.loop ? slicePath(r.path, x.fa, x.fb) : r.path
        })
        .filter((_, i) => i % 3 === 0),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [routes.data, tripKey],
  )
  // "You" (where the trip starts) and the target (where it ends), shown once both are chosen.
  const fromPlace = from === 'me' ? undefined : places.data?.find((p) => p.id === from)
  const youAt: LngLat | undefined = to ? (from === 'me' ? DEMO_LOCATION : fromPlace ? [fromPlace.lng, fromPlace.lat] : undefined) : undefined
  const targetPlace = to ? places.data?.find((p) => p.id === to) : undefined
  const targetAt: LngLat | undefined = targetPlace ? [targetPlace.lng, targetPlace.lat] : undefined
  const endsKey = youAt && targetAt ? `${youAt.join(',')}|${targetAt.join(',')}` : ''
  const fit = useMemo(
    () => (selRoute ? selRoute.path : tripFit.length || endsKey ? [...tripFit, ...(youAt && targetAt ? [youAt, targetAt] : [])] : allFit),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [selRoute, tripFit, endsKey, allFit],
  )

  if (places.error || routes.error) return <ErrorState onRetry={() => (places.reload(), routes.reload())} />
  if (!places.data || !routes.data) return <Loading />

  const toName = places.data.find((p) => p.id === to)?.name ?? ''
  const fromName = from === 'me' ? t('you') : (fromPlace?.name ?? '')
  // Signs only for the routes on screen: the selected vehicle's route, the routes serving the trip, or all.
  const signRoutes = selRouteId ? [selRouteId] : trip ? trip.map((x) => x.id) : null
  const signPins: SignPin[] = built.signs
    .filter((s) => !signRoutes || signRoutes.some((id) => id in s.onRoute))
    .map((s) => {
      const state = s.kind === 'light' ? lightState(s.id, now) : undefined
      return { id: s.id, kind: s.kind, lng: s.lng, lat: s.lat, state, label: t(SIGN_KEY[s.kind]) + (state ? `: ${t(LIGHT_KEY[state])}` : '') }
    })
  const crowded = visible.length > 12
  const strip = [...visible].sort((a, b) => a.routeId.localeCompare(b.routeId) || a.frac - b.frac).slice(0, 40)
  const pins: MapPin[] = [
    ...places.data
      .filter((p) => p.type === 'terminal')
      .map<MapPin>((p) => ({ id: `pl-${p.id}`, lng: p.lng, lat: p.lat, glyph: '🚏', label: p.name, size: 'sm', color: '#fff' })),
    ...(selRoute?.stops ?? [])
      .map((s) => places.data!.find((p) => p.id === s.placeId))
      .filter((p): p is NonNullable<typeof p> => !!p && p.type !== 'terminal')
      .map<MapPin>((p) => ({ id: `ss-${p.id}`, lng: p.lng, lat: p.lat, glyph: '•', label: p.name, size: 'sm', color: '#fff' })),
    ...visible.map<MapPin>((v) => ({
      id: v.vehicleId,
      lng: v.lng,
      lat: v.lat,
      glyph: KIND_GLYPH[v.kind],
      label: kindLabel(v.kind, t),
      // Smaller markers when the map is busy so they overlap less.
      size: crowded && v.vehicleId !== selected ? 'sm' : undefined,
      color: '#fff',
      pointer: {
        ring: KIND_COLOR[v.kind],
        badge: SEAT_COLOR[v.seat],
        tag: !crowded || v.vehicleId === selected ? routes.data?.find((r) => r.id === v.routeId)?.code : undefined,
        pulse: (!crowded || v.vehicleId === selected) && freshness(v, now) === 'fresh',
      },
      faded: freshness(v, now) === 'stale',
      selected: v.vehicleId === selected,
      onClick: () => setSelected(v.vehicleId),
    })),
    ...(youAt && targetAt
      ? [
          {
            id: 'you',
            lng: youAt[0],
            lat: youAt[1],
            glyph: '🧍',
            label: t('you'),
            color: '#fff',
            selected: true,
            pointer: { ring: '#1a73e8', tag: fromName, pulse: true },
          },
          {
            id: 'target',
            lng: targetAt[0],
            lat: targetAt[1],
            glyph: '🏁',
            label: toName,
            color: '#fff',
            selected: true,
            pointer: { ring: '#d32f2f', tag: toName },
          },
        ]
      : []),
  ]

  const pl = places.data
  const nameOf = (id: string) => (id === 'me' ? t('myLocation') : (pl.find((p) => p.id === id)?.name ?? ''))
  const ORDER = { home: 0, work: 1, other: 2 } as const
  const savedList = (saved.data ?? []).filter((x) => pl.some((p) => p.id === x.placeId)).sort((a, b) => ORDER[a.kind] - ORDER[b.kind])
  const savedHere = savedList.find((x) => x.placeId === to)
  const KIND_LABEL = { home: t('kindHome'), work: t('kindWork'), other: t('kindOther') } as const
  const recentList = (recent.data ?? [])
    .filter((r) => (r.from === 'me' || pl.some((p) => p.id === r.from)) && pl.some((p) => p.id === r.to))
    .filter((r) => !(r.from === from && r.to === to))
    .slice(0, 2)
  const quick = (
    <div className="quick">
      {savedList.length > 0 && (
        <div className="chip-row" role="group" aria-label={t('savedTitle')}>
          {savedList.map((x) => (
            <button
              key={x.id}
              type="button"
              className={`chip btnchip${x.placeId === to ? ' on' : ''}`}
              aria-pressed={x.placeId === to}
              onClick={() => setTo(x.placeId)}
            >
              {x.kind === 'other' ? nameOf(x.placeId) : `${KIND_LABEL[x.kind]} · ${nameOf(x.placeId)}`}
            </button>
          ))}
        </div>
      )}
      {to && savedHere && (
        <button type="button" className="link small" onClick={() => api.removeSaved(savedHere.id)}>
          ★ {t('unsavePlace')}
        </button>
      )}
      {to && !savedHere && (
        <>
          <button type="button" className="link small" aria-expanded={saveOpen} onClick={() => setSaveOpen((o) => !o)}>
            ☆ {t('savePlaceStar')}
          </button>
          {saveOpen && (
            <div className="chip-row" role="group" aria-label={t('savedAs')}>
              {(['home', 'work', 'other'] as const).map((k) => (
                <button
                  key={k}
                  type="button"
                  className="chip btnchip"
                  onClick={async () => {
                    await api.savePlace(to, k)
                    setSaveOpen(false)
                  }}
                >
                  {KIND_LABEL[k]}
                </button>
              ))}
            </div>
          )}
        </>
      )}
      {recentList.length > 0 && (
        <div className="recent">
          <div className="row between">
            <small className="muted">{t('recentTitle')}</small>
            <button type="button" className="link small" onClick={() => api.clearRecent()}>
              {t('clearRecent')}
            </button>
          </div>
          {recentList.map((r) => (
            <button
              key={`${r.from}-${r.to}`}
              type="button"
              className="recent-item"
              title={`${nameOf(r.from)} → ${nameOf(r.to)}`}
              onClick={() => {
                setFrom(r.from)
                setTo(r.to)
              }}
            >
              {nameOf(r.from)} → {nameOf(r.to)}
            </button>
          ))}
        </div>
      )}
    </div>
  )
  const searchCard = (
    <Card className={desktop ? 'panel' : 'search-float glass'}>
      <div className="route-inputs">
        <span className="route-dots" aria-hidden="true">
          <i className="dot-from" />
          <i className="dot-line" />
          <i className="dot-to" />
        </span>
        <div className="route-fields">
          <PlacePicker label={t('from')} value={from} onChange={setFrom} places={places.data} allowMe compact />
          <PlacePicker label={t('to')} value={to} onChange={setTo} places={places.data} compact />
        </div>
        <button
          className="icon-btn"
          aria-label={t('swap')}
          disabled={from === 'me' || !to}
          onClick={() => {
            setFrom(to)
            setTo(from)
          }}
        >
          <Icon name="swap" />
        </button>
      </div>
      {quick}
      <button
        className="btn primary block"
        disabled={!from || !to}
        onClick={() => {
          api.addRecent(from, to)
          nav(`/options?from=${from}&to=${to}`)
        }}
      >
        {t('findRides')}
      </button>
    </Card>
  )
  const sheetCard = sel ? (
    <Card className={desktop ? 'panel' : 'sheet-float glass'}>
      <span className="grab" aria-hidden="true" />
      <div className="row between">
        <KindBadge kind={sel.kind} />
        <button className="link" onClick={() => setSelected(undefined)}>
          {t('close')}
        </button>
      </div>
      <h2>{selRoute ? `${selRoute.code} · ${selRoute.name}` : ''}</h2>
      <div className="row wrap">
        <SeatBadge seat={sel.seat} />
        {sel.paused && <span className="chip">{t('paused')}</span>}
        {sel.waiting && <span className="chip">🚦 {t('atLight')}</span>}
        {sel.traffic && sel.traffic !== 'low' && <span className="chip">🚥 {t(LEVEL_KEY[sel.traffic])}</span>}
        {selRoute && <VerificationChip v={selRoute.verification} />}
      </div>
      <p className={freshness(sel, now) === 'stale' ? 'warn' : 'muted'}>
        {freshness(sel, now) === 'stale' ? t('staleNote') : ageText(ageSeconds(sel, now), t)}
      </p>
      <div className="row between">
        {selRoute && (
          <span className="fare">
            {t('fare')}:{' '}
            <strong>
              ₱{selRoute.minFare}–{selRoute.maxFare}
            </strong>
          </span>
        )}
        {selRoute && (
          <Link className="btn primary small" to={`/ride/${selRoute.id}`}>
            {t('viewRoute')}
          </Link>
        )}
      </div>
    </Card>
  ) : null

  return (
    <>
      <div className={`map-hero${!sel && strip.length ? ' has-strip' : ''}`}>
        {desktop && (
          <div className="map-stack">
            {searchCard}
            {sel ? (
              sheetCard
            ) : (
              <>
                <Card className="panel">
                  <h2>{t('tricycleShort')}</h2>
                  <small className="muted">{t('tricycleNearby')}</small>
                  <ul className="plain">
                    {(tricycles.data ?? []).map((a) => (
                      <li key={a.area}>
                        🛺 {a.area}: ~{a.count}
                      </li>
                    ))}
                  </ul>
                </Card>
                <details className="card panel">
                  <summary>
                    {t('vehicleList')} · {visible.length}
                  </summary>
                  <ul className="plain list vlist">
                    {visible.map((v) => {
                      const r = routes.data?.find((x) => x.id === v.routeId)
                      return (
                        <li key={v.vehicleId} className="row between wrap">
                          <button className="link" onClick={() => setSelected(v.vehicleId)}>
                            {KIND_GLYPH[v.kind]} {kindLabel(v.kind, t)} · {r?.name}
                          </button>
                          <SeatBadge seat={v.seat} />
                        </li>
                      )
                    })}
                  </ul>
                </details>
              </>
            )}
          </div>
        )}
        <MapView
          label={t('liveVehicles')}
          lines={lines}
          traffic
          signs={signPins}
          pins={pins}
          fit={fit}
          fitKey={`${desktop ? 'd' : 'm'}-${selRoute ? `sel-${selRoute.id}` : tripFit.length || endsKey ? `trip-${tripKey}-${endsKey}` : 'home'}`}
          height="100%"
          padding={desktop ? DESKTOP_PADDING : selRoute ? SHEET_PADDING : MAP_PADDING}
        />

        {!desktop && searchCard}

        {!hasToken && <p className="notice float-notice">{t('mapNoToken')}</p>}

        {!sel && strip.length > 0 && (
          <div className="fleet-strip" role="list" aria-label={t('vehicleList')}>
            {strip.map((v) => {
              const r = routes.data?.find((x) => x.id === v.routeId)
              return (
                <button
                  key={v.vehicleId}
                  role="listitem"
                  className={`fleet-chip${freshness(v, now) === 'stale' ? ' faded' : ''}`}
                  onClick={() => setSelected(v.vehicleId)}
                >
                  <span className="fleet-av" style={{ ['--ring' as string]: KIND_COLOR[v.kind] }}>
                    {KIND_GLYPH[v.kind]}
                    <i className="pin-badge" style={{ background: SEAT_COLOR[v.seat] }} aria-hidden="true" />
                  </span>
                  <span className="fleet-txt">
                    <b>{r?.code}</b>
                    <small>{t(SEAT_KEY[v.seat])}</small>
                  </span>
                </button>
              )
            })}
          </div>
        )}

        {sel ? (
          !desktop && sheetCard
        ) : (
          <div className="live-pill glass" role="status">
            <span className="live-dot" aria-hidden="true" />
            {trip && trip.length === 0
              ? t('noOptions')
              : trip
                ? `${t('showingToward', { place: toName })} · ${visible.length}`
                : visible.length === 0
                  ? t('noLiveAny')
                  : `${visible.length} ${t('liveVehicles').toLowerCase()}`}
          </div>
        )}
      </div>

      {!desktop && (
        <Card>
          <h2>{t('tricycleNearby')}</h2>
          <ul className="plain">
            {(tricycles.data ?? []).map((a) => (
              <li key={a.area}>
                🛺 {a.area}: ~{a.count}
              </li>
            ))}
          </ul>
        </Card>
      )}

      {!desktop && (
        <details className="card">
          <summary>{t('vehicleList')}</summary>
          <ul className="plain list">
            {visible.map((v) => {
              const r = routes.data?.find((x) => x.id === v.routeId)
              return (
                <li key={v.vehicleId} className="row between wrap">
                  <button className="link" onClick={() => setSelected(v.vehicleId)}>
                    {KIND_GLYPH[v.kind]} {kindLabel(v.kind, t)} · {r?.name}
                  </button>
                  <SeatBadge seat={v.seat} />
                </li>
              )
            })}
          </ul>
        </details>
      )}
    </>
  )
}
