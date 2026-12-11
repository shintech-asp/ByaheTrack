import { useEffect, useMemo, useRef, useState, type FormEvent } from 'react'
import { useNavigate } from 'react-router-dom'
import * as api from '../../api'
import { useAsync } from '../../api/useAsync'
import MapView, { hasToken, type MapLine, type MapPin } from '../../components/MapView'
import { Card, PageHead } from '../../components/ui'
import { nearestFraction, pointAt, uid } from '../../lib/geo'
import { snapSegment } from '../../lib/snap'
import { useDesktop } from '../../lib/useDesktop'
import { useSession, useT } from '../../session'
import type { LngLat, VehicleKind } from '../../types'

type Mode = 'path' | 'stop' | 'turn'
interface Named {
  name: string
  lng: number
  lat: number
}
interface Waypoint {
  id: string
  lng: number
  lat: number
}
interface Turn {
  label: string
  lng: number
  lat: number
}

const START_FIT: LngLat[] = [
  [120.93, 14.335],
  [120.98, 14.225],
]

export default function RouteBuilder() {
  const t = useT()
  const desktop = useDesktop()
  const nav = useNavigate()
  const { session } = useSession()
  const ops = useAsync(() => api.listOperators(), [])
  const asOperator = session.role === 'operator' ? ops.data?.find((o) => o.id === session.operatorId) : undefined

  const [name, setName] = useState('')
  const [kind, setKind] = useState<VehicleKind>('jeepney')
  const [isLoop, setIsLoop] = useState(false)
  const [first, setFirst] = useState('05:00')
  const [last, setLast] = useState('21:00')
  const [freq, setFreq] = useState('10')
  const [minFare, setMinFare] = useState('13')
  const [maxFare, setMaxFare] = useState('30')
  const [mode, setMode] = useState<Mode>('path')
  // Tapped waypoints, plus the road geometry that joins each one to the previous one.
  const [wps, setWps] = useState<Waypoint[]>([])
  const [segs, setSegs] = useState<Record<string, LngLat[]>>({})
  const [snap, setSnap] = useState(hasToken)
  const [snapStatus, setSnapStatus] = useState<'idle' | 'busy' | 'failed'>('idle')
  const wpsRef = useRef<Waypoint[]>([])
  useEffect(() => {
    wpsRef.current = wps
  }, [wps])
  const path: LngLat[] = useMemo(() => {
    const out: LngLat[] = []
    wps.forEach((w, i) => {
      if (i === 0) return void out.push([w.lng, w.lat])
      const seg = segs[w.id] ?? [
        [wps[i - 1].lng, wps[i - 1].lat],
        [w.lng, w.lat],
      ]
      out.push(...seg.slice(1))
    })
    return out
  }, [wps, segs])
  const [stops, setStops] = useState<Named[]>([])
  const [turns, setTurns] = useState<Turn[]>([])
  const [error, setError] = useState('')
  const [done, setDone] = useState('')
  const [busy, setBusy] = useState(false)
  const errorRef = useRef<HTMLParagraphElement>(null)

  /** Stops and turns sit on the drawn line, so they always match the route. */
  function onLine(lng: number, lat: number): LngLat {
    return path.length >= 2 ? pointAt(path, nearestFraction(path, [lng, lat])) : [lng, lat]
  }

  function onMapClick(lng: number, lat: number) {
    if (mode === 'path') {
      const w: Waypoint = { id: uid('w'), lng, lat }
      const prev = wpsRef.current[wpsRef.current.length - 1]
      setWps((p) => [...p, w])
      if (prev && snap) {
        setSnapStatus('busy')
        snapSegment([prev.lng, prev.lat], [lng, lat]).then(
          (seg) => {
            // Ignore the result if the point was undone while the request was running.
            if (wpsRef.current.some((x) => x.id === w.id)) setSegs((s) => ({ ...s, [w.id]: seg }))
            setSnapStatus('idle')
          },
          () => setSnapStatus('failed'),
        )
      }
    } else if (mode === 'stop') {
      const [x, y] = onLine(lng, lat)
      setStops((s) => [...s, { name: t('stopDefault', { n: s.length + 1 }), lng: x, lat: y }])
    } else {
      const [x, y] = onLine(lng, lat)
      setTurns((all) => [...all, { label: '', lng: x, lat: y }])
    }
  }

  function undo() {
    if (mode === 'path') {
      setSnapStatus('idle')
      setWps((p) => p.slice(0, -1))
    } else if (mode === 'stop') setStops((s) => s.slice(0, -1))
    else setTurns((x) => x.slice(0, -1))
  }

  const lines: MapLine[] = path.length > 1 ? [{ id: 'draft', coords: path, color: '#d6336c', width: 5 }] : []
  const pins: MapPin[] = useMemo(
    () => [
      ...wps.map<MapPin>((p, i) => {
        // Show each point where the snapped line actually passes, not where the finger landed.
        const seg = i === 0 ? segs[wps[1]?.id ?? ''] : segs[p.id]
        const at = seg ? (i === 0 ? seg[0] : seg[seg.length - 1]) : [p.lng, p.lat]
        return { id: `pt-${i}`, lng: at[0], lat: at[1], glyph: i === 0 ? 'S' : '•', label: `${t('modePath')} ${i + 1}`, size: 'sm', color: '#fff' }
      }),
      ...stops.map<MapPin>((s, i) => ({ id: `st-${i}`, lng: s.lng, lat: s.lat, glyph: '🚏', label: s.name, size: 'sm', color: '#fff' })),
      ...turns.map<MapPin>((x, i) => ({ id: `tn-${i}`, lng: x.lng, lat: x.lat, glyph: '↰', label: x.label || t('modeTurn'), size: 'sm', color: '#ffe9a8' })),
    ],
    [wps, segs, stops, turns, t],
  )

  async function submit(e: FormEvent) {
    e.preventDefault()
    setError('')
    const fail = (m: string) => {
      setError(m)
      setTimeout(() => errorRef.current?.scrollIntoView({ block: 'center', behavior: 'smooth' }), 50)
    }
    if (!name.trim()) return fail(t('needName'))
    if (path.length < 2) return fail(t('needPath'))
    if (stops.length < 2) return fail(t('needStops'))
    setBusy(true)
    let closed = path
    if (isLoop) {
      // Close the loop along the road as well.
      const a = wps[wps.length - 1]
      const b = wps[0]
      let back: LngLat[] = [
        [a.lng, a.lat],
        [b.lng, b.lat],
      ]
      if (snap) back = await snapSegment([a.lng, a.lat], [b.lng, b.lat]).catch(() => back)
      closed = [...path, ...back.slice(1)]
    }
    const route = await api.saveRoute({
      name: name.trim(),
      kind,
      isLoop,
      firstTrip: first,
      lastTrip: last,
      frequencyMin: Number(freq) || 10,
      minFare: Number(minFare) || 0,
      maxFare: Number(maxFare) || 0,
      path: closed,
      stops,
      turns: turns.map((x) => ({ ...x, label: x.label || t('modeTurn') })),
      operatorId: asOperator?.id,
      operatorVerified: asOperator?.status === 'verified',
    })
    setBusy(false)
    setDone(route.status === 'published' ? t('routeSubmittedLive') : t('routeSubmittedPending'))
    setTimeout(() => nav(asOperator ? '/operator/routes' : '/builder'), 1500)
  }

  const modes: { m: Mode; label: string }[] = [
    { m: 'path', label: t('modePath') },
    { m: 'stop', label: t('modeStop') },
    { m: 'turn', label: t('modeTurn') },
  ]

  return (
    <form onSubmit={submit} className="bld stack">
      <PageHead title={t('builderTitle')} />
      <Card>
        <label className="field">
          <span>{t('routeName')}</span>
          <input value={name} onChange={(e) => setName(e.target.value)} />
        </label>
        <div className="row two">
          <label className="field">
            <span>{t('vehicleType')}</span>
            <select value={kind} onChange={(e) => setKind(e.target.value as VehicleKind)}>
              <option value="jeepney">{t('kindJeepney')}</option>
              <option value="uv">{t('kindUv')}</option>
              <option value="bus">{t('kindBus')}</option>
              <option value="tricycle">{t('kindTricycle')}</option>
            </select>
          </label>
          <label className="check">
            <input type="checkbox" checked={isLoop} onChange={(e) => setIsLoop(e.target.checked)} /> {t('loopRoute')}
          </label>
        </div>
        <div className="row two">
          <label className="field">
            <span>{t('firstTrip')}</span>
            <input type="time" value={first} onChange={(e) => setFirst(e.target.value)} />
          </label>
          <label className="field">
            <span>{t('lastTrip')}</span>
            <input type="time" value={last} onChange={(e) => setLast(e.target.value)} />
          </label>
        </div>
        <div className="row two">
          <label className="field">
            <span>{t('frequency')}</span>
            <input type="number" min={1} value={freq} onChange={(e) => setFreq(e.target.value)} inputMode="numeric" />
          </label>
          <span />
        </div>
        <div className="row two">
          <label className="field">
            <span>{t('minFare')}</span>
            <input type="number" min={0} value={minFare} onChange={(e) => setMinFare(e.target.value)} inputMode="numeric" />
          </label>
          <label className="field">
            <span>{t('maxFare')}</span>
            <input type="number" min={0} value={maxFare} onChange={(e) => setMaxFare(e.target.value)} inputMode="numeric" />
          </label>
        </div>
      </Card>

      <div className="bld-map stack">
        <div className="row wrap" role="group" aria-label={t('builderTitle')}>
          {modes.map((x) => (
            <button type="button" key={x.m} className={`chip btnchip${mode === x.m ? ' on' : ''}`} aria-pressed={mode === x.m} onClick={() => setMode(x.m)}>
              {x.label}
            </button>
          ))}
          <button type="button" className="btn small" onClick={undo}>
            {t('undo')}
          </button>
          <button
            type="button"
            className="btn small"
            onClick={() => {
              setWps([])
              setSegs({})
              setSnapStatus('idle')
              setStops([])
              setTurns([])
            }}
          >
            {t('clearAll')}
          </button>
        </div>
        <p className="muted">
          {t('clickMap')} {t('pathPoints', { n: wps.length })}
        </p>
        <label className="check">
          <input type="checkbox" checked={snap} disabled={!hasToken} onChange={(e) => setSnap(e.target.checked)} /> {t('snapToRoad')}
        </label>
        {snapStatus === 'busy' && (
          <p className="muted" role="status">
            {t('snapping')}
          </p>
        )}
        {snapStatus === 'failed' && (
          <p className="warn" role="status">
            {t('snapFailed')}
          </p>
        )}
        {!hasToken && (
          <p className="notice">
            {t('mapNoToken')} {t('snapNeedsMap')}
          </p>
        )}
        <MapView
          label={t('builderTitle')}
          lines={lines}
          pins={pins}
          fit={START_FIT}
          fitKey="builder"
          onMapClick={onMapClick}
          height={desktop ? '72dvh' : '42dvh'}
        />
      </div>

      {stops.length > 0 && (
        <Card>
          <h2>{t('stopsLabel')}</h2>
          {stops.map((s, i) => (
            <div className="row" key={i}>
              <input
                aria-label={t('stopName')}
                value={s.name}
                onChange={(e) => setStops((all) => all.map((x, j) => (j === i ? { ...x, name: e.target.value } : x)))}
              />
              <button type="button" className="btn small" onClick={() => setStops((all) => all.filter((_, j) => j !== i))}>
                {t('remove')}
              </button>
            </div>
          ))}
        </Card>
      )}
      {turns.length > 0 && (
        <Card>
          <h2>{t('turnsLabel')}</h2>
          {turns.map((x, i) => (
            <div className="row" key={i}>
              <input
                aria-label={t('turnLabel')}
                placeholder={t('turnLabel')}
                value={x.label}
                onChange={(e) => setTurns((all) => all.map((y, j) => (j === i ? { ...y, label: e.target.value } : y)))}
              />
              <button type="button" className="btn small" onClick={() => setTurns((all) => all.filter((_, j) => j !== i))}>
                {t('remove')}
              </button>
            </div>
          ))}
        </Card>
      )}

      {error && (
        <p className="warn" role="alert" ref={errorRef}>
          {error}
        </p>
      )}
      {done && (
        <p className="ok" role="status">
          {done}
        </p>
      )}
      <button className="btn primary block" disabled={busy || !!done}>
        {t('submitRoute')}
      </button>
    </form>
  )
}
