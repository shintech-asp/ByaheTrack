import { db } from '../data/db'
import { SPEED_MPS } from '../data/seed'
import { haversine, nearestFraction, pathLength, pointAt } from '../lib/geo'
import type { LngLat, Route, VehicleKind } from '../types'

/**
 * Live traffic for the simulator, from the Mapbox Directions API (driving-traffic profile).
 * For each route we ask for the live speed and congestion of every road segment, map them onto
 * the route's own line, and let vehicles drive at the speed traffic allows. Refreshes every 5 minutes.
 * Where Mapbox has no live reading for a stretch, vehicles fall back to their typical speed.
 */
export type TrafficLevel = 'low' | 'moderate' | 'heavy' | 'severe'

const TOKEN = (import.meta.env.VITE_MAPBOX_TOKEN as string | undefined) ?? ''
const BUCKETS = 400
const REFRESH_MS = 5 * 60 * 1000

interface Profile {
  at: number
  /** Live speed in m/s per slice of the route (NaN where unknown). */
  speed: Float32Array
  level: (TrafficLevel | undefined)[]
  /** live duration / typical duration for the whole trip (1 = normal). */
  ratio: number
  avgSpeed: number
}

const profiles = new Map<string, Profile>()
let timer: ReturnType<typeof setInterval> | undefined

/** How fast each kind of vehicle drives compared with surrounding traffic, and its top speed (m/s). */
const FACTOR: Record<VehicleKind, number> = { jeepney: 0.8, uv: 0.95, bus: 0.85, tricycle: 0.6 }
const TOP: Record<VehicleKind, number> = { jeepney: 11, uv: 16, bus: 14, tricycle: 7 }

function levelFor(congestion: string | undefined, speed: number): TrafficLevel | undefined {
  if (congestion === 'low' || congestion === 'moderate' || congestion === 'heavy' || congestion === 'severe') return congestion
  // No congestion label from Mapbox: judge by the live speed itself.
  if (!Number.isFinite(speed)) return undefined
  if (speed < 2.5) return 'severe'
  if (speed < 5) return 'heavy'
  if (speed < 8) return 'moderate'
  return undefined
}

/** Three waypoints along the route (start, middle, end): the most the driving-traffic profile allows. */
function waypoints(route: Route): LngLat[] {
  return [pointAt(route.path, 0), pointAt(route.path, route.isLoop ? 0.5 : 0.5), pointAt(route.path, route.isLoop ? 0.999 : 1)]
}

async function fetchProfile(route: Route): Promise<Profile | undefined> {
  const pts = waypoints(route)
  const url =
    `https://api.mapbox.com/directions/v5/mapbox/driving-traffic/${pts.map((p) => p.join(',')).join(';')}` +
    `?geometries=geojson&overview=full&annotations=distance,duration,speed,congestion&access_token=${encodeURIComponent(TOKEN)}`
  const res = await fetch(url)
  if (!res.ok) return undefined
  const data = (await res.json()) as {
    routes?: {
      duration: number
      duration_typical?: number
      geometry: { coordinates: LngLat[] }
      legs: { annotation?: { speed?: number[]; congestion?: string[] } }[]
    }[]
  }
  const r = data.routes?.[0]
  if (!r) return undefined
  const coords = r.geometry.coordinates
  const speeds = r.legs.flatMap((l) => l.annotation?.speed ?? [])
  const cong = r.legs.flatMap((l) => l.annotation?.congestion ?? [])

  const sum = new Float64Array(BUCKETS)
  const cnt = new Uint16Array(BUCKETS)
  const votes: Record<string, number>[] = Array.from({ length: BUCKETS }, () => ({}))
  for (let i = 0; i < coords.length - 1 && i < speeds.length; i++) {
    const mid: LngLat = [(coords[i][0] + coords[i + 1][0]) / 2, (coords[i][1] + coords[i + 1][1]) / 2]
    const f = nearestFraction(route.path, mid)
    if (haversine(pointAt(route.path, f), mid) > 40) continue // traffic chose a different road here
    const b = Math.min(BUCKETS - 1, Math.floor(f * BUCKETS))
    sum[b] += speeds[i]
    cnt[b]++
    const c = cong[i] ?? 'unknown'
    votes[b][c] = (votes[b][c] ?? 0) + 1
  }
  const speed = new Float32Array(BUCKETS).fill(NaN)
  const level: (TrafficLevel | undefined)[] = new Array(BUCKETS).fill(undefined)
  let total = 0
  let n = 0
  for (let b = 0; b < BUCKETS; b++) {
    if (!cnt[b]) continue
    speed[b] = sum[b] / cnt[b]
    total += speed[b]
    n++
    const top = Object.entries(votes[b])
      .filter(([k]) => k !== 'unknown')
      .sort((a, c) => c[1] - a[1])[0]
    level[b] = levelFor(top?.[0], speed[b])
  }
  if (!n) return undefined
  return { at: Date.now(), speed, level, ratio: r.duration_typical ? r.duration / r.duration_typical : 1, avgSpeed: total / n }
}

async function refresh() {
  if (!TOKEN) return
  const routes = db().routes.filter((r) => r.path.length > 1 && pathLength(r.path) > 300)
  const queue = [...routes]
  const worker = async () => {
    for (let r = queue.shift(); r; r = queue.shift()) {
      try {
        const p = await fetchProfile(r)
        if (p) profiles.set(r.id, p)
      } catch {
        /* offline or rate-limited: keep the previous reading */
      }
    }
  }
  await Promise.all([worker(), worker(), worker()])
}

/** Starts (once) the periodic live-traffic refresh. */
export function startTraffic() {
  if (timer || !TOKEN) return
  void refresh()
  timer = setInterval(() => void refresh(), REFRESH_MS)
}

export function stopTraffic() {
  if (timer) clearInterval(timer)
  timer = undefined
}

function bucketAt<T>(arr: ArrayLike<T>, frac: number, missing: (v: T) => boolean): T | undefined {
  const b = Math.min(BUCKETS - 1, Math.max(0, Math.floor(frac * BUCKETS)))
  for (let d = 0; d <= 3; d++) {
    for (const i of [b - d, b + d]) {
      if (i >= 0 && i < BUCKETS && !missing(arr[i])) return arr[i]
    }
  }
  return undefined
}

/** Live traffic at a point on a route, if Mapbox has a reading there. */
export function trafficAt(routeId: string, frac: number): { speed: number; level?: TrafficLevel } | undefined {
  const p = profiles.get(routeId)
  if (!p) return undefined
  const speed = bucketAt(p.speed, frac, (v) => Number.isNaN(v))
  if (speed === undefined) return undefined
  return { speed, level: bucketAt(p.level, frac, (v) => v === undefined) }
}

/** Speed (m/s, before the demo speed-up) a vehicle drives at here, now. */
export function drivingSpeed(kind: VehicleKind, routeId: string, frac: number): number {
  const live = trafficAt(routeId, frac)
  if (!live) return SPEED_MPS[kind]
  return Math.min(TOP[kind], Math.max(1.5, live.speed * FACTOR[kind]))
}

/** Average driving speed over the whole route, for ETAs. */
export function routeSpeed(kind: VehicleKind, routeId: string): number {
  const p = profiles.get(routeId)
  if (!p) return SPEED_MPS[kind]
  return Math.min(TOP[kind], Math.max(1.5, p.avgSpeed * FACTOR[kind]))
}

/** Live trip time relative to typical (1 = normal, 1.3 = 30% slower). */
export function trafficRatio(routeId: string): number {
  return profiles.get(routeId)?.ratio ?? 1
}
