import { hashFrac, haversine, nearestFraction, pathLength, pointAt } from '../lib/geo'
import type { Route } from '../types'

/**
 * Sample road furniture along the routes: traffic lights, stop and yield signs, pedestrian crossings,
 * railroad crossings and school zones. Positions are generated from the route geometry (illustrative,
 * not surveyed). Phase 3 can replace this with real data (for example OpenStreetMap) behind the same shape.
 */
export type SignKind = 'light' | 'stop' | 'yield' | 'crossing' | 'rail' | 'school'
export type LightState = 'green' | 'yellow' | 'red'

export interface RoadSign {
  id: string
  kind: SignKind
  lng: number
  lat: number
  /** Position of this sign along every route that passes through it (0 to 1). */
  onRoute: Record<string, number>
}

/** Seconds of a full signal cycle. */
const GREEN = 18
const YELLOW = 3
const RED = 19
const CYCLE = GREEN + YELLOW + RED

/** Each light runs the same cycle but starts at its own point in it, so they are not all in step. */
export function lightState(id: string, now: number): LightState {
  const t = (now / 1000 + hashFrac(id) * CYCLE * 3) % CYCLE
  if (t < GREEN) return 'green'
  if (t < GREEN + YELLOW) return 'yellow'
  return 'red'
}

interface Candidate {
  kind: SignKind
  routeId: string
  frac: number
}

function candidates(route: Route): Candidate[] {
  const len = pathLength(route.path)
  const out: Candidate[] = []
  const add = (kind: SignKind, frac: number) => {
    if (frac > 0.02 && frac < 0.98) out.push({ kind, routeId: route.id, frac })
  }
  if (route.isLoop) {
    // Neighbourhood loops: stop signs at the turns, a crossing before each stop, a school zone.
    route.turns.forEach((t) => add('stop', t.fraction))
    route.stops.slice(1).forEach((s) => add('crossing', s.fraction - 0.03))
    add('school', 0.15 + hashFrac(route.id) * 0.2)
    return out
  }
  const lights = Math.max(1, Math.round(len / 1700))
  for (let i = 0; i < lights; i++) add('light', ((i + 0.55) / lights) * 0.92 + 0.04)
  route.stops.forEach((s) => {
    if (s.fraction > 0.05 && s.fraction < 0.95) add('crossing', s.fraction - 8 / len)
  })
  for (let i = 0; i < Math.floor(len / 4200); i++) add('yield', 0.2 + i * 0.27 + hashFrac(route.id + i) * 0.08)
  add('school', 0.12 + hashFrac(route.id + 's') * 0.76)
  if (len > 7000 && hashFrac(route.id + 'rail') > 0.4) add('rail', 0.3 + hashFrac(route.id + 'r') * 0.4)
  return out
}

interface Built {
  signs: RoadSign[]
  lightsByRoute: Map<string, { id: string; frac: number }[]>
}

let cache: { sig: string; built: Built } | undefined

/** Builds (and caches) the signs for a set of routes. Signs of one kind within 30 m are merged, so routes sharing a road share its lights. */
export function signsFor(routes: Route[]): Built {
  const sig = routes.map((r) => `${r.id}:${r.path.length}`).join(',')
  if (cache?.sig === sig) return cache.built

  const signs: RoadSign[] = []
  for (const route of routes) {
    for (const c of candidates(route)) {
      const [lng, lat] = pointAt(route.path, c.frac)
      if (signs.some((s) => s.kind === c.kind && haversine([s.lng, s.lat], [lng, lat]) < 30)) continue
      signs.push({ id: `sg-${signs.length + 1}`, kind: c.kind, lng, lat, onRoute: {} })
    }
  }
  // Record where each sign sits on every route that passes within 20 m of it.
  for (const s of signs) {
    for (const r of routes) {
      const f = nearestFraction(r.path, [s.lng, s.lat])
      if (haversine(pointAt(r.path, f), [s.lng, s.lat]) <= 20) s.onRoute[r.id] = f
    }
  }
  const lightsByRoute = new Map<string, { id: string; frac: number }[]>()
  for (const s of signs) {
    if (s.kind !== 'light') continue
    for (const [routeId, frac] of Object.entries(s.onRoute)) {
      const list = lightsByRoute.get(routeId) ?? []
      list.push({ id: s.id, frac })
      lightsByRoute.set(routeId, list)
    }
  }
  const built = { signs, lightsByRoute }
  cache = { sig, built }
  return built
}
