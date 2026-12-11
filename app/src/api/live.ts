import { useSyncExternalStore } from 'react'
import { db } from '../data/db'
import { lightState, signsFor } from '../data/signs'
import { drivingSpeed, routeSpeed, startTraffic, trafficAt } from './traffic'
import { FLAKY_VEHICLE, SPEED_MPS } from '../data/seed'
import { hashFrac, pathLength, pointAt } from '../lib/geo'
import type { Freshness, LiveVehicle, Route, SeatStatus } from '../types'

/**
 * Phase 1 live feed: a simulator. Phase 3 replaces this module with a WebSocket client
 * that exposes the same `useLive()` hook, so screens do not change.
 *
 * Vehicles move DEMO_SPEEDUP times faster than real life so testers can watch them.
 */
export const DEMO_SPEEDUP = 3
export const STALE_AFTER_S = 30
export const HIDE_AFTER_S = 90

interface Sim {
  frac: number
  dir: 1 | -1
  lastSeen: number
}

const sims = new Map<string, Sim>()
let snapshot: LiveVehicle[] = []
const listeners = new Set<() => void>()
let timer: ReturnType<typeof setInterval> | undefined
let last = Date.now()

const nextSeat: Record<SeatStatus, SeatStatus> = { empty: 'filling', filling: 'full', full: 'empty' }

function isSilent(vehicleId: string, auto: boolean, now: number): boolean {
  if (!auto || vehicleId !== FLAKY_VEHICLE) return false
  const s = (now / 1000) % 240
  return s > 60 && s < 200
}

export function effectiveSpeed(kind: LiveVehicle['kind'], routeId?: string, frac?: number): number {
  if (!routeId) return SPEED_MPS[kind] * DEMO_SPEEDUP
  return (frac === undefined ? routeSpeed(kind, routeId) : drivingSpeed(kind, routeId, frac)) * DEMO_SPEEDUP
}

function tick() {
  const now = Date.now()
  const dt = Math.min((now - last) / 1000, 5)
  last = now
  const d = db()
  const active = new Set(d.trips.map((t) => t.vehicleId))
  for (const id of [...sims.keys()]) if (!active.has(id)) sims.delete(id)

  const out: LiveVehicle[] = []
  const lights = signsFor(d.routes).lightsByRoute
  for (const trip of d.trips) {
    const veh = d.vehicles.find((v) => v.id === trip.vehicleId)
    const route = veh?.routeId ? d.routes.find((r) => r.id === veh.routeId) : undefined
    if (!veh || !route) continue
    let s = sims.get(trip.vehicleId)
    if (!s) {
      s = { frac: trip.startFrac ?? hashFrac(trip.vehicleId), dir: 1, lastSeen: now }
      sims.set(trip.vehicleId, s)
    }
    let waiting = false
    if (!isSilent(trip.vehicleId, trip.auto, now)) {
      s.lastSeen = now
      if (!trip.paused) {
        const len = pathLength(route.path) || 1
        const step = (effectiveSpeed(veh.kind, route.id, s.frac) * dt) / len
        const dirNow = route.isLoop ? 1 : s.dir
        let next = s.frac + dirNow * step
        // Stop a few metres before a red (or yellow, if there is room to brake) traffic light.
        let nearest = Infinity
        for (const L of lights.get(route.id) ?? []) {
          const stopAt = L.frac - dirNow * (9 / len)
          const away = dirNow * (stopAt - s.frac)
          if (away < -1e-9 || dirNow * (next - stopAt) <= 0) continue
          const st = lightState(L.id, now)
          if ((st === 'red' || (st === 'yellow' && away * len > 12)) && away < nearest) {
            nearest = away
            next = stopAt
            waiting = true
          }
        }
        if (route.isLoop) {
          s.frac = next % 1
          s.dir = 1
        } else {
          s.frac = next
          if (s.frac >= 1) {
            s.frac = 1
            s.dir = -1
          } else if (s.frac <= 0) {
            s.frac = 0
            s.dir = 1
          }
        }
      }
    }
    if (trip.auto && Math.random() < 0.01 * dt) trip.seat = nextSeat[trip.seat]
    const [lng, lat] = pointAt(route.path, s.frac)
    out.push({
      vehicleId: trip.vehicleId,
      routeId: route.id,
      kind: veh.kind,
      lng,
      lat,
      frac: s.frac,
      dir: s.dir,
      seat: trip.seat,
      paused: trip.paused,
      waiting,
      traffic: trafficAt(route.id, s.frac)?.level,
      lastSeen: s.lastSeen,
    })
  }
  snapshot = out
  listeners.forEach((fn) => fn())
}

function subscribe(fn: () => void) {
  listeners.add(fn)
  if (!timer) {
    last = Date.now()
    startTraffic()
    timer = setInterval(tick, 250)
    tick()
  }
  return () => {
    listeners.delete(fn)
    if (listeners.size === 0 && timer) {
      clearInterval(timer)
      timer = undefined
    }
  }
}

/** Force an immediate update after a trip starts or ends. */
export function syncLive() {
  if (timer) tick()
}

export function useLive(): LiveVehicle[] {
  return useSyncExternalStore(subscribe, () => snapshot)
}

export function ageSeconds(v: LiveVehicle, now = Date.now()): number {
  return Math.max(0, Math.round((now - v.lastSeen) / 1000))
}

export function freshness(v: LiveVehicle, now = Date.now()): Freshness {
  const age = (now - v.lastSeen) / 1000
  if (age > HIDE_AFTER_S) return 'hidden'
  if (age > STALE_AFTER_S) return 'stale'
  return 'fresh'
}

/**
 * Minutes until a live vehicle reaches the boarding point while travelling in wantedDir.
 * Vehicles shuttle back and forth on non-loop routes, so a vehicle that is heading the
 * other way or already past the stop still arrives after it turns around at the terminal.
 */
export function etaMinutes(v: LiveVehicle, route: Route, boardFrac: number, wantedDir: 1 | -1): number {
  const f = v.frac
  let distFrac: number
  if (route.isLoop) {
    distFrac = boardFrac - f
    if (distFrac < 0) distFrac += 1
  } else if (wantedDir === 1) {
    distFrac = v.dir === 1 ? (f <= boardFrac ? boardFrac - f : 1 - f + 1 + boardFrac) : f + boardFrac
  } else {
    distFrac = v.dir === -1 ? (f >= boardFrac ? f - boardFrac : f + 1 + (1 - boardFrac)) : 1 - f + (1 - boardFrac)
  }
  const meters = distFrac * pathLength(route.path)
  return Math.max(1, Math.round(meters / effectiveSpeed(v.kind, route.id) / 60))
}
