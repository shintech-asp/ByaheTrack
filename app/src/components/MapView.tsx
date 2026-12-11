import { useEffect, useMemo, useRef, useState, type MouseEvent } from 'react'
import Map, { Layer, Marker, NavigationControl, Source, type MapMouseEvent, type MapRef } from 'react-map-gl/mapbox'
import 'mapbox-gl/dist/mapbox-gl.css'
import { boundsOf } from '../lib/geo'
import type { SignKind, LightState } from '../data/signs'
import type { LngLat } from '../types'

export interface MapLine {
  id: string
  coords: LngLat[]
  color: string
  dashed?: boolean
  width?: number
  opacity?: number
}

export interface MapPin {
  id: string
  lng: number
  lat: number
  glyph: string
  label: string
  color?: string
  faded?: boolean
  size?: 'sm' | 'md'
  selected?: boolean
  onClick?: () => void
  /** Teardrop style used for live vehicles: coloured ring, pointer tail and optional label. */
  pointer?: { ring: string; badge?: string; tag?: string; pulse?: boolean }
}

export interface SignPin {
  id: string
  kind: SignKind
  lng: number
  lat: number
  state?: LightState
  label: string
}

/** Road signs are drawn only when zoomed in this far, so the zoomed-out map stays readable. */
const SIGN_ZOOM = 13.3

interface Props {
  lines?: MapLine[]
  /** Show Mapbox live traffic (congestion on the roads) under the route lines. */
  traffic?: boolean
  signs?: SignPin[]
  pins?: MapPin[]
  /** Points the map should fit into view. Re-fits when fitKey changes. */
  fit: LngLat[]
  fitKey: string
  onMapClick?: (lng: number, lat: number) => void
  label: string
  height?: string
  /** Pixels kept free around the fitted area, for example under a floating search card. */
  padding?: { top: number; bottom: number; left: number; right: number }
}

const TOKEN = (import.meta.env.VITE_MAPBOX_TOKEN as string | undefined) ?? ''
export const hasToken = TOKEN.length > 0
const MAP_STYLE = 'mapbox://styles/mapbox/streets-v12'

export default function MapView(props: Props) {
  return hasToken ? <MapboxMap {...props} /> : <SchematicMap {...props} />
}

function MapboxMap({ lines = [], traffic, signs = [], pins = [], fit, fitKey, onMapClick, label, height, padding }: Props) {
  const pad = padding ?? { top: 50, bottom: 50, left: 50, right: 50 }
  const ref = useRef<MapRef>(null)
  const bounds = useMemo(() => boundsOf(fit), [fit])
  const [view, setView] = useState<{ zoom: number; box: [number, number, number, number] }>()
  const syncView = () => {
    const m = ref.current
    const b = m?.getBounds()
    if (m && b) setView({ zoom: m.getZoom(), box: [b.getWest(), b.getSouth(), b.getEast(), b.getNorth()] })
  }
  const shownSigns = useMemo(
    () =>
      view && view.zoom >= SIGN_ZOOM ? signs.filter((s) => s.lng >= view.box[0] && s.lng <= view.box[2] && s.lat >= view.box[1] && s.lat <= view.box[3]) : [],
    [signs, view],
  )

  useEffect(() => {
    ref.current?.fitBounds(bounds, { padding: pad, duration: 500, maxZoom: 15 })
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [fitKey])

  return (
    <div className="map-wrap" style={{ height }} role="application" aria-label={label}>
      <Map
        ref={ref}
        mapboxAccessToken={TOKEN}
        mapStyle={MAP_STYLE}
        initialViewState={{ bounds, fitBoundsOptions: { padding: pad, maxZoom: 15 } }}
        onLoad={syncView}
        onMoveEnd={syncView}
        onClick={(e: MapMouseEvent) => onMapClick?.(e.lngLat.lng, e.lngLat.lat)}
        cursor={onMapClick ? 'crosshair' : undefined}
      >
        <NavigationControl showCompass={false} position="top-right" />
        {traffic && (
          <Source id="live-traffic" type="vector" url="mapbox://mapbox.mapbox-traffic-v1">
            <Layer
              id="live-traffic-line"
              type="line"
              source-layer="traffic"
              minzoom={9}
              layout={{ 'line-cap': 'round', 'line-join': 'round' }}
              paint={{
                'line-color': [
                  'match',
                  ['get', 'congestion'],
                  'low',
                  '#2fbf71',
                  'moderate',
                  '#f2a900',
                  'heavy',
                  '#e5433a',
                  'severe',
                  '#8c1d18',
                  'rgba(0,0,0,0)',
                ],
                'line-width': ['interpolate', ['linear'], ['zoom'], 9, 1.5, 13, 3.5, 16, 7],
                'line-offset': ['interpolate', ['linear'], ['zoom'], 11, 0, 14, 4, 17, 8],
                'line-opacity': 0.95,
              }}
            />
          </Source>
        )}
        {lines.map((l) => (
          <Source key={l.id} id={l.id} type="geojson" data={{ type: 'Feature', properties: {}, geometry: { type: 'LineString', coordinates: l.coords } }}>
            <Layer
              id={`${l.id}-line`}
              type="line"
              layout={{ 'line-cap': 'round', 'line-join': 'round' }}
              paint={{
                'line-color': l.color,
                'line-width': l.width ?? 4,
                'line-opacity': l.opacity ?? 0.85,
                ...(l.dashed ? { 'line-dasharray': [2, 2] } : {}),
              }}
            />
          </Source>
        ))}
        {shownSigns.map((s) => (
          <Marker key={s.id} longitude={s.lng} latitude={s.lat} anchor="center" style={{ zIndex: 0, pointerEvents: 'none' }}>
            <span className={`sgn sgn-${s.kind}`} role="img" aria-label={s.label} title={s.label}>
              {s.kind === 'light' && (
                <>
                  <i className={s.state === 'red' ? 'on r' : 'r'} />
                  <i className={s.state === 'yellow' ? 'on y' : 'y'} />
                  <i className={s.state === 'green' ? 'on g' : 'g'} />
                </>
              )}
              {s.kind === 'stop' && <b>STOP</b>}
              {s.kind === 'yield' && <b>▽</b>}
              {s.kind === 'crossing' && <b>🚶</b>}
              {s.kind === 'rail' && <b>✕</b>}
              {s.kind === 'school' && <b>🏫</b>}
            </span>
          </Marker>
        ))}
        {pins.map((p) => (
          <Marker
            key={p.id}
            longitude={p.lng}
            latitude={p.lat}
            anchor={p.pointer ? 'bottom' : 'center'}
            style={{ zIndex: p.selected ? 10 : p.pointer ? 2 : 1 }}
            ref={(m) => {
              // Mapbox labels every marker "Map marker"; use the real name instead.
              m?.getElement().setAttribute('aria-label', p.label)
            }}
          >
            {p.pointer ? (
              <div
                className={`vpin-wrap pin-${p.size ?? 'md'}${p.faded ? ' faded' : ''}${p.selected ? ' selected' : ''}`}
                style={{ ['--ring' as string]: p.pointer.ring }}
              >
                {p.pointer.pulse && <span className="pin-pulse" aria-hidden="true" />}
                <span className="pin-tail" aria-hidden="true" />
                <button
                  type="button"
                  className="pin vpin"
                  aria-label={p.label}
                  title={p.label}
                  onClick={(e) => {
                    e.stopPropagation()
                    p.onClick?.()
                  }}
                >
                  <span aria-hidden="true">{p.glyph}</span>
                  {p.pointer.badge && <i className="pin-badge" style={{ background: p.pointer.badge }} aria-hidden="true" />}
                </button>
                {p.pointer.tag && <span className="pin-tag">{p.pointer.tag}</span>}
              </div>
            ) : (
              <button
                type="button"
                className={`pin pin-${p.size ?? 'md'}${p.faded ? ' faded' : ''}${p.selected ? ' selected' : ''}${p.onClick ? '' : ' inert'}`}
                style={{ background: p.color }}
                aria-label={p.label}
                title={p.label}
                onClick={(e) => {
                  e.stopPropagation()
                  p.onClick?.()
                }}
              >
                <span aria-hidden="true">{p.glyph}</span>
              </button>
            )}
          </Marker>
        ))}
      </Map>
    </div>
  )
}

const VW = 400
const VH = 520

function SchematicMap({ lines = [], pins = [], fit, onMapClick, label, height }: Props) {
  const view = useMemo(() => {
    const [[minLng, minLat], [maxLng, maxLat]] = boundsOf(fit.length ? fit : [[120.93, 14.22]])
    const k = Math.cos(((minLat + maxLat) / 2) * (Math.PI / 180))
    const w = Math.max((maxLng - minLng) * k, 0.002)
    const h = Math.max(maxLat - minLat, 0.002)
    const pad = 36
    const scale = Math.min((VW - pad * 2) / w, (VH - pad * 2) / h)
    const ox = (VW - w * scale) / 2
    const oy = (VH - h * scale) / 2
    const project = (lng: number, lat: number): [number, number] => [ox + (lng - minLng) * k * scale, oy + (maxLat - lat) * scale]
    const unproject = (x: number, y: number): LngLat => [minLng + (x - ox) / (k * scale), maxLat - (y - oy) / scale]
    return { project, unproject }
  }, [fit])

  function handleClick(e: MouseEvent<SVGSVGElement>) {
    if (!onMapClick) return
    const rect = e.currentTarget.getBoundingClientRect()
    const s = Math.min(rect.width / VW, rect.height / VH)
    const x = (e.clientX - rect.left - (rect.width - VW * s) / 2) / s
    const y = (e.clientY - rect.top - (rect.height - VH * s) / 2) / s
    const [lng, lat] = view.unproject(x, y)
    onMapClick(lng, lat)
  }

  return (
    <div className="map-wrap schematic" style={{ height }}>
      <svg viewBox={`0 0 ${VW} ${VH}`} role="img" aria-label={label} onClick={handleClick} style={{ cursor: onMapClick ? 'crosshair' : undefined }}>
        <rect width={VW} height={VH} fill="#eef3ee" />
        {lines.map((l) => (
          <polyline
            key={l.id}
            points={l.coords.map(([lng, lat]) => view.project(lng, lat).join(',')).join(' ')}
            fill="none"
            stroke={l.color}
            strokeWidth={l.width ?? 4}
            strokeOpacity={l.opacity ?? 0.85}
            strokeDasharray={l.dashed ? '6 6' : undefined}
            strokeLinecap="round"
            strokeLinejoin="round"
          />
        ))}
        {pins.map((p) => {
          const [x, y] = view.project(p.lng, p.lat)
          const r = p.size === 'sm' ? 9 : 14
          return (
            <g
              key={p.id}
              transform={`translate(${x},${y})`}
              opacity={p.faded ? 0.45 : 1}
              role="button"
              tabIndex={0}
              aria-label={p.label}
              style={{ cursor: p.onClick ? 'pointer' : 'default' }}
              onClick={(e) => {
                e.stopPropagation()
                p.onClick?.()
              }}
              onKeyDown={(e) => {
                if (e.key === 'Enter' || e.key === ' ') p.onClick?.()
              }}
            >
              <circle r={r} fill={p.color ?? '#fff'} stroke={p.selected ? '#000' : '#333'} strokeWidth={p.selected ? 3 : 1.5} />
              <text textAnchor="middle" dominantBaseline="central" fontSize={r * 1.1}>
                {p.glyph}
              </text>
            </g>
          )
        })}
      </svg>
    </div>
  )
}
