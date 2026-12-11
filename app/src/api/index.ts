import { legMetrics, nearestPlaceId, planLegs } from '../lib/trip'
import { commit, db } from '../data/db'
import { SPEED_MPS } from '../data/seed'
import { nearestFraction, pathLength, uid } from '../lib/geo'
import type {
  AvailabilityLevel,
  ActivityAction,
  ActivityEntry,
  AuditAction,
  AuditEntry,
  BadgeId,
  Driver,
  Flag,
  LevelId,
  LngLat,
  ModeratorUser,
  Region,
  Operator,
  OperatorType,
  Place,
  Report,
  Reputation,
  Review,
  Route,
  RecentSearch,
  SavedPlace,
  SeatStatus,
  StaffMember,
  StaffRole,
  Trip,
  TripSummary,
  Vehicle,
  VehicleKind,
} from '../types'
import { DEMO_SPEEDUP, syncLive } from './live'

/**
 * Mock API. Every function returns a Promise like a real backend would.
 * Phase 3 swaps this module for real HTTP calls; the screens do not change.
 */
const delay = (ms = 120) => new Promise((r) => setTimeout(r, ms))

export const DEMO_LOCATION: LngLat = [120.9445, 14.3228]
export const REPORT_RADIUS_M = 300

// ---------- Availability (paper formula: w = reputation * exp(-lambda * age)) ----------
const LAMBDA_PER_MIN: Record<VehicleKind, number> = { jeepney: 1 / 15, uv: 1 / 45, bus: 1 / 30, tricycle: 1 / 10 }
const SEAT_SCORE: Record<SeatStatus | 'none', number> = { empty: 1, filling: 0.5, full: 0, none: 0 }
const MIN_WEIGHT = 0.3

export interface Availability {
  level: AvailabilityLevel
  source: 'live' | 'reports' | 'none'
  reportCount: number
}

export function computeAvailability(route: Route, placeId: string, now = Date.now()): Availability {
  const reports = db().reports.filter((r) => r.routeId === route.id && r.placeId === placeId)
  let wSum = 0
  let vSum = 0
  for (const r of reports) {
    const ageMin = (now - r.at) / 60000
    const w = r.reputation * Math.exp(-LAMBDA_PER_MIN[route.kind] * ageMin)
    wSum += w
    vSum += w * SEAT_SCORE[r.seat]
  }
  if (wSum < MIN_WEIGHT) return { level: 'norecent', source: 'none', reportCount: reports.length }
  const avg = vSum / wSum
  const level: AvailabilityLevel = avg >= 0.6 ? 'many' : avg >= 0.25 ? 'few' : 'none'
  return { level, source: 'reports', reportCount: reports.length }
}

// ---------- Catalog ----------
export async function listPlaces(): Promise<Place[]> {
  await delay()
  const d = db()
  const stopsOf = (live: boolean) => new Set(d.routes.filter((r) => (r.status === 'published') === live).flatMap((r) => r.stops.map((s) => s.placeId)))
  const published = stopsOf(true)
  const hidden = [...stopsOf(false)].filter((id) => !published.has(id))
  return d.places.filter((p) => !hidden.includes(p.id))
}

export async function listRoutes(opts: { includePending?: boolean } = {}): Promise<Route[]> {
  await delay()
  return db().routes.filter((r) => opts.includePending || r.status === 'published')
}

export async function getRoute(id: string): Promise<Route> {
  await delay()
  const r = db().routes.find((x) => x.id === id)
  if (!r) throw new Error('Route not found')
  return r
}

export interface RideLeg {
  route: Route
  fromPlaceId: string
  toPlaceId: string
  fare: number
  minutes: number
  stopsBetween: number
  dir: 1 | -1
  availability: Availability
}

/** A way to get from A to B: one ride, or several with transfers. The top-level fields describe the first ride. */
export interface RideOption {
  route: Route
  fromPlaceId: string
  toPlaceId: string
  fare: number
  minutes: number
  stopsBetween: number
  dir: 1 | -1
  availability: Availability
  legs: RideLeg[]
  transfers: number
}

/** Average wait, in minutes, between getting off one ride and boarding the next. */
const TRANSFER_WAIT_MIN = 5

export async function planTrips(fromId: string, toId: string): Promise<RideOption[]> {
  await delay(200)
  const d = db()
  const from = fromId === 'me' ? nearestPlaceId(d.places, DEMO_LOCATION) : fromId
  const out: RideOption[] = planLegs(
    d.routes.filter((r) => r.status === 'published'),
    from,
    toId,
  ).map((itinerary) => {
    const legs: RideLeg[] = itinerary.map((l) => ({
      route: l.route,
      fromPlaceId: l.fromPlaceId,
      toPlaceId: l.toPlaceId,
      dir: l.dir,
      ...legMetrics(l.route, l.fromPlaceId, l.toPlaceId),
      availability: computeAvailability(l.route, l.fromPlaceId),
    }))
    const first = legs[0]
    return {
      route: first.route,
      fromPlaceId: first.fromPlaceId,
      toPlaceId: legs[legs.length - 1].toPlaceId,
      fare: legs.reduce((n, l) => n + l.fare, 0),
      minutes: legs.reduce((n, l) => n + l.minutes, 0) + TRANSFER_WAIT_MIN * (legs.length - 1),
      stopsBetween: legs.reduce((n, l) => n + l.stopsBetween, 0),
      dir: first.dir,
      availability: first.availability,
      legs,
      transfers: legs.length - 1,
    }
  })
  return out.sort((x, y) => x.minutes - y.minutes).slice(0, 6)
}

export async function getAvailability(routeId: string, placeId: string): Promise<Availability> {
  await delay(60)
  const route = db().routes.find((r) => r.id === routeId)
  if (!route) throw new Error('Route not found')
  return computeAvailability(route, placeId)
}

/** Demo estimate of free-roam tricycles around a place (area count, never exact positions). */
export async function nearbyTricycles(): Promise<{ area: string; count: number }[]> {
  await delay(80)
  return [
    { area: 'Salawag', count: 4 },
    { area: 'Burol', count: 2 },
  ]
}

// ---------- Route reviews (thumbs up or down with a comment) ----------
export interface ReviewStats {
  up: number
  down: number
}

/** Thumbs-up and thumbs-down counts for each route. */
export async function reviewStats(routeIds: string[]): Promise<Record<string, ReviewStats>> {
  await delay(60)
  const out: Record<string, ReviewStats> = Object.fromEntries(routeIds.map((id) => [id, { up: 0, down: 0 }]))
  for (const r of db().reviews) if (out[r.routeId]) out[r.routeId][r.vote]++
  return out
}

/** Reviews of a route, newest first. */
export async function listReviews(routeId: string): Promise<Review[]> {
  await delay(80)
  return db().reviews.filter((r) => r.routeId === routeId)
}

/** Recent commented reviews for several routes at once (for the rotating comments on a ride option). */
export async function recentComments(routeIds: string[], limit = 6): Promise<(Review & { code: string; kind: VehicleKind })[]> {
  await delay(60)
  const d = db()
  return d.reviews
    .filter((r) => routeIds.includes(r.routeId) && r.comment)
    .slice(0, limit * routeIds.length)
    .map((r) => {
      const rt = d.routes.find((x) => x.id === r.routeId)
      return { ...r, code: rt?.code ?? '', kind: rt?.kind ?? ('jeepney' as VehicleKind) }
    })
    .sort((a, b) => Number(!!b.mine) - Number(!!a.mine) || hashOrder(a.id) - hashOrder(b.id))
    .slice(0, limit)
}

const hashOrder = (s: string) => [...s].reduce((h, c) => (h * 31 + c.charCodeAt(0)) >>> 0, 7)

export async function addReview(input: { routeId: string; vote: Review['vote']; comment: string; author?: string }): Promise<void> {
  await delay(150)
  const d = db()
  // One review per person per route: a new one replaces the old.
  d.userReviews = (d.userReviews ?? []).filter((r) => r.routeId !== input.routeId)
  d.userReviews.push({
    id: uid('rv'),
    routeId: input.routeId,
    author: input.author?.trim() || 'You',
    vote: input.vote,
    comment: input.comment.trim().slice(0, 280),
    at: Date.now(),
    mine: true,
  })
  commit()
}

/** Moderator: remove a review (sample or user-written). */
export async function removeReview(id: string): Promise<void> {
  await delay(100)
  const d = db()
  const rv = d.reviews.find((r) => r.id === id)
  const rt = rv && d.routes.find((r) => r.id === rv.routeId)
  audit('review_removed', rt ? `${rt.code} ${rt.name}` : id)
  if (d.userReviews?.some((r) => r.id === id)) d.userReviews = d.userReviews.filter((r) => r.id !== id)
  else d.removedReviews = [...(d.removedReviews ?? []), id]
  commit()
}

// ---------- Moderation ----------
export interface ModerationQueue {
  routes: Route[]
  operators: Operator[]
  flags: Flag[]
}

function audit(action: AuditAction, target: string, note?: string) {
  const d = db()
  d.audit = [{ id: uid('au'), at: Date.now(), action, target, note }, ...(d.audit ?? [])].slice(0, 200)
}

export async function listAudit(): Promise<AuditEntry[]> {
  await delay(80)
  return db().audit ?? []
}

export async function getModerationQueue(regionId?: string): Promise<ModerationQueue> {
  await delay(120)
  ensureRegions()
  const d = db()
  const regions = d.regions!
  // A region that no longer exists is ignored, so a stale filter can never hide pending work.
  const rid = regionId && regions.some((r) => r.id === regionId) ? regionId : undefined
  const routeIn = (r: Route) => !rid || regionsOfRoute(r, d.places, regions).includes(rid)
  const opIn = (o: Operator) => !rid || regionOfOperator(o, regions) === rid
  return {
    routes: d.routes.filter((r) => (r.status === 'pending' || r.status === 'needs_info') && routeIn(r)),
    operators: d.operators.filter((o) => o.status === 'pending' && opIn(o)),
    flags: d.flags.filter((f) => {
      if (!rid) return true
      if (f.targetType === 'route') {
        const r = d.routes.find((x) => x.id === f.targetId)
        return !!r && routeIn(r)
      }
      const op = d.operators.find((o) => o.id === d.vehicles.find((v) => v.id === f.targetId)?.operatorId)
      return !!op && opIn(op)
    }),
  }
}

export async function decideRoute(id: string, decision: 'approve' | 'reject' | 'info', note = ''): Promise<void> {
  await delay(150)
  const r = db().routes.find((x) => x.id === id)
  if (!r) return
  r.status = decision === 'approve' ? 'published' : decision === 'reject' ? 'rejected' : 'needs_info'
  if (decision === 'approve') r.verification = 'community'
  r.modNote = decision === 'approve' ? undefined : note.trim() || undefined
  audit(decision === 'approve' ? 'route_approved' : decision === 'reject' ? 'route_rejected' : 'route_info', `${r.code} ${r.name}`, r.modNote)
  commit()
}

export async function decideOperator(id: string, decision: 'verify' | 'suspend'): Promise<void> {
  await delay(150)
  const o = db().operators.find((x) => x.id === id)
  if (!o) return
  o.status = decision === 'verify' ? 'verified' : 'suspended'
  audit(decision === 'verify' ? 'org_verified' : 'org_suspended', o.name)
  commit()
}

export async function dismissFlag(id: string): Promise<void> {
  await delay(100)
  const d = db()
  const f = d.flags.find((x) => x.id === id)
  d.flags = d.flags.filter((x) => x.id !== id)
  if (f) audit('flag_dismissed', f.reason)
  commit()
}

export interface Coverage {
  published: number
  byKind: Record<VehicleKind, number>
  verifiedPct: number
  stops: number
  liveVehicles: number
  totalVehicles: number
  onlyReported: Route[]
  noReviews: number
  noTurns: number
}

export async function getCoverage(): Promise<Coverage> {
  await delay(120)
  const d = db()
  const pub = d.routes.filter((r) => r.status === 'published')
  const byKind: Record<VehicleKind, number> = { jeepney: 0, uv: 0, bus: 0, tricycle: 0 }
  pub.forEach((r) => (byKind[r.kind] += 1))
  const reviewed = new Set(d.reviews.map((r) => r.routeId))
  return {
    published: pub.length,
    byKind,
    verifiedPct: pub.length ? Math.round((pub.filter((r) => r.verification !== 'reported').length / pub.length) * 100) : 0,
    stops: new Set(pub.flatMap((r) => r.stops.map((s) => s.placeId))).size,
    liveVehicles: d.trips.length,
    totalVehicles: d.vehicles.length,
    onlyReported: pub.filter((r) => r.verification === 'reported'),
    noReviews: pub.filter((r) => !reviewed.has(r.id)).length,
    noTurns: pub.filter((r) => r.turns.length === 0).length,
  }
}

// ---------- Community reports and flags ----------
export interface ReportInput {
  routeId: string
  placeId: string
  seat: SeatStatus | 'none'
  queue: Report['queue']
  departureMin?: number
  distanceM: number
}

export async function submitReport(input: ReportInput): Promise<void> {
  await delay(250)
  if (input.distanceM > REPORT_RADIUS_M) throw new Error('too-far')
  db().userReports.push({
    id: uid('rp'),
    routeId: input.routeId,
    placeId: input.placeId,
    seat: input.seat,
    queue: input.queue,
    departureMin: input.departureMin,
    reputation: 1,
    at: Date.now(),
  })
  commit()
}

export async function submitFlag(f: { targetType: 'route' | 'vehicle'; targetId: string; reason: string; details: string }): Promise<void> {
  await delay(200)
  db().flags.push({ id: uid('fl'), at: Date.now(), ...f })
  commit()
}

// ---------- Operators ----------
export async function listOperators(): Promise<Operator[]> {
  await delay(60)
  return db().operators
}

export async function getOperator(id: string): Promise<Operator> {
  await delay(60)
  const o = db().operators.find((x) => x.id === id)
  if (!o) throw new Error('Operator not found')
  return o
}

export async function registerOperator(input: { name: string; type: OperatorType; region: string; contact: string }): Promise<Operator> {
  await delay(300)
  const op: Operator = { id: uid('op'), status: 'pending', ...input }
  db().operators.push(op)
  if (db().staff) db().staff!.unshift(ownerFor(op))
  commit()
  return op
}

/** Demo only: stands in for a moderator verifying the organization (Phase 2 builds the real console). */
export async function simulateVerification(id: string): Promise<void> {
  await delay(200)
  const o = db().operators.find((x) => x.id === id)
  if (o) o.status = 'verified'
  commit()
}

export async function listDrivers(operatorId: string): Promise<Driver[]> {
  await delay()
  return db().drivers.filter((d) => d.operatorId === operatorId && d.status !== 'removed')
}

export async function addDriver(operatorId: string, name: string, phone: string): Promise<Driver> {
  await delay(200)
  const d: Driver = { id: uid('drv'), operatorId, name, phone, status: 'active' }
  db().drivers.push(d)
  log(operatorId, 'driver_added', name)
  commit()
  return d
}

export async function inviteDriver(operatorId: string): Promise<Driver> {
  await delay(200)
  const code = Math.random().toString(36).slice(2, 8).toUpperCase()
  const d: Driver = { id: uid('drv'), operatorId, name: '', phone: '', status: 'invited', inviteCode: code }
  db().drivers.push(d)
  log(operatorId, 'driver_invited', code)
  commit()
  return d
}

export async function setDriverStatus(id: string, status: Driver['status']): Promise<void> {
  await delay(120)
  const d = db().drivers.find((x) => x.id === id)
  if (d) {
    const was = d.status
    d.status = status
    if (status === 'active' || status === 'removed')
      log(d.operatorId, status === 'active' ? 'driver_approved' : was === 'requested' ? 'driver_declined' : 'driver_removed', d.name || d.inviteCode || '—')
    if (status === 'removed') {
      db().vehicles.forEach((v) => (v.driverIds = v.driverIds.filter((x) => x !== id)))
      db().trips = db().trips.filter((t) => t.driverId !== id)
      syncLive()
    }
  }
  commit()
}

export async function acceptInvite(code: string, name: string, phone: string): Promise<{ driver: Driver; operator: Operator }> {
  await delay(250)
  const d = db().drivers.find((x) => x.status === 'invited' && x.inviteCode?.toUpperCase() === code.trim().toUpperCase())
  if (!d) throw new Error('invalid-code')
  d.name = name
  d.phone = phone
  d.status = 'active'
  d.inviteCode = undefined
  commit()
  return { driver: d, operator: db().operators.find((o) => o.id === d.operatorId)! }
}

export async function listVehicles(operatorId: string): Promise<Vehicle[]> {
  await delay()
  return db().vehicles.filter((v) => v.operatorId === operatorId)
}

export async function addVehicle(input: {
  operatorId: string
  kind: VehicleKind
  plate: string
  capacity: number
  routeId?: string
  driverId?: string
}): Promise<Vehicle> {
  await delay(250)
  const v: Vehicle = {
    id: uid('v'),
    operatorId: input.operatorId,
    kind: input.kind,
    plate: input.plate,
    capacity: input.capacity,
    routeId: input.routeId,
    driverIds: input.driverId ? [input.driverId] : [],
    status: 'approved',
  }
  db().vehicles.push(v)
  log(input.operatorId, 'vehicle_added', input.plate)
  commit()
  return v
}

export async function setVehicleStatus(id: string, status: Vehicle['status']): Promise<void> {
  await delay(120)
  const v = db().vehicles.find((x) => x.id === id)
  if (v) {
    const was = v.status
    v.status = status
    log(v.operatorId, status === 'approved' ? (was === 'suspended' ? 'vehicle_reinstated' : 'vehicle_approved') : 'vehicle_suspended', v.plate)
    if (status !== 'approved') {
      db().trips = db().trips.filter((t) => t.vehicleId !== id)
      syncLive()
    }
  }
  commit()
}

export async function listOperatorRoutes(operatorId: string): Promise<Route[]> {
  await delay()
  return db().routes.filter((r) => r.operatorId === operatorId)
}

// ---------- Driver ----------
export interface DriverContext {
  driver: Driver
  operator: Operator
  vehicle?: Vehicle
  route?: Route
  trip?: Trip
}

export async function listDrivers_all(): Promise<Driver[]> {
  await delay(60)
  return db().drivers.filter((d) => d.status === 'active')
}

export async function getDriverContext(driverId: string): Promise<DriverContext> {
  await delay()
  const d = db()
  const driver = d.drivers.find((x) => x.id === driverId && x.status === 'active')
  if (!driver) throw new Error('Driver not found')
  const operator = d.operators.find((o) => o.id === driver.operatorId)!
  const vehicle = d.vehicles.find((v) => v.driverIds.includes(driverId))
  const route = vehicle?.routeId ? d.routes.find((r) => r.id === vehicle.routeId) : undefined
  const trip = vehicle ? d.trips.find((t) => t.vehicleId === vehicle.id) : undefined
  return { driver, operator, vehicle, route, trip }
}

export async function giveConsent(driverId: string): Promise<void> {
  await delay(100)
  const d = db().drivers.find((x) => x.id === driverId)
  if (d) d.consentAt = Date.now()
  commit()
}

export async function startTrip(vehicleId: string, driverId: string): Promise<void> {
  await delay(200)
  const v = db().vehicles.find((x) => x.id === vehicleId)
  if (!v || v.status !== 'approved') throw new Error('not-approved')
  db().trips = db().trips.filter((t) => t.vehicleId !== vehicleId)
  db().trips.push({
    vehicleId,
    driverId,
    startedAt: Date.now(),
    paused: false,
    seat: 'empty',
    auto: false,
    startFrac: 0,
    seatLog: [{ seat: 'empty', at: Date.now() }],
    pausedMs: 0,
  })
  commit()
  syncLive()
}

export async function endTrip(vehicleId: string): Promise<TripSummary | undefined> {
  await delay(150)
  const d = db()
  const trip = d.trips.find((t) => t.vehicleId === vehicleId)
  d.trips = d.trips.filter((t) => t.vehicleId !== vehicleId)
  let summary: TripSummary | undefined
  if (trip && trip.driverId && !trip.auto) {
    const now = Date.now()
    const veh = d.vehicles.find((v) => v.id === vehicleId)
    const route = veh?.routeId ? d.routes.find((r) => r.id === veh.routeId) : undefined
    const pausedMs = (trip.pausedMs ?? 0) + (trip.paused && trip.pausedAt ? now - trip.pausedAt : 0)
    const movingMs = Math.max(0, now - trip.startedAt - pausedMs)
    const speed = SPEED_MPS[veh?.kind ?? 'jeepney'] * DEMO_SPEEDUP
    const len = route ? pathLength(route.path) : 0
    const meters = speed * (movingMs / 1000)
    const frac = len > 0 ? Math.min(1, meters / len) : 0
    const log = trip.seatLog ?? [{ seat: trip.seat, at: trip.startedAt }]
    const seatMs: Record<SeatStatus, number> = { empty: 0, filling: 0, full: 0 }
    log.forEach((e, i) => {
      seatMs[e.seat] += Math.max(0, (log[i + 1]?.at ?? now) - e.at)
    })
    summary = {
      id: uid('ts'),
      driverId: trip.driverId,
      vehicleId,
      plate: veh?.plate ?? '',
      routeCode: route?.code ?? '',
      routeName: route?.name ?? '',
      kind: veh?.kind ?? 'jeepney',
      startedAt: trip.startedAt,
      endedAt: now,
      movingMs,
      pausedMs,
      km: meters / 1000,
      stopsPassed: route ? route.stops.filter((s) => s.fraction > 0.001 && s.fraction <= frac + 0.001).length : 0,
      stopsTotal: route?.stops.length ?? 0,
      seatMs,
    }
    d.tripSummaries = [summary, ...(d.tripSummaries ?? [])].slice(0, 30)
  }
  commit()
  syncLive()
  return summary
}

export async function patchTrip(vehicleId: string, patch: Partial<Pick<Trip, 'paused' | 'seat'>>): Promise<void> {
  const t = db().trips.find((x) => x.vehicleId === vehicleId)
  if (t) {
    const now = Date.now()
    if (patch.seat && patch.seat !== t.seat) t.seatLog = [...(t.seatLog ?? [{ seat: t.seat, at: t.startedAt }]), { seat: patch.seat, at: now }]
    if (patch.paused !== undefined && patch.paused !== t.paused) {
      if (patch.paused) t.pausedAt = now
      else {
        t.pausedMs = (t.pausedMs ?? 0) + (t.pausedAt ? now - t.pausedAt : 0)
        t.pausedAt = undefined
      }
    }
    Object.assign(t, patch)
  }
  commit()
  syncLive()
}

export async function listTripSummaries(driverId: string): Promise<TripSummary[]> {
  await delay(80)
  return (db().tripSummaries ?? []).filter((s) => s.driverId === driverId)
}

// ---------- Route builder ----------
export interface RouteDraft {
  name: string
  kind: VehicleKind
  isLoop: boolean
  firstTrip: string
  lastTrip: string
  frequencyMin: number
  minFare: number
  maxFare: number
  path: LngLat[]
  stops: { name: string; lng: number; lat: number }[]
  turns: { label: string; lng: number; lat: number }[]
  operatorId?: string
  operatorVerified: boolean
}

export async function saveRoute(draft: RouteDraft): Promise<Route> {
  await delay(300)
  const d = db()
  const len = pathLength(draft.path)
  const minutesTotal = len / (SPEED_MPS[draft.kind] * 60)
  const withFrac = draft.stops.map((s) => ({ ...s, fraction: nearestFraction(draft.path, [s.lng, s.lat]) })).sort((a, b) => a.fraction - b.fraction)
  const stops = withFrac.map((s) => {
    const place: Place = { id: uid('p'), name: s.name, type: 'stop', lng: s.lng, lat: s.lat }
    d.places.push(place)
    return { placeId: place.id, fraction: s.fraction, minutes: Math.round(s.fraction * minutesTotal) }
  })
  const publishNow = !!draft.operatorId && draft.operatorVerified
  const route: Route = {
    id: uid('r'),
    code: draft.name.slice(0, 3).toUpperCase() + '-' + Math.floor(Math.random() * 90 + 10),
    name: draft.name,
    kind: draft.kind,
    operatorId: draft.operatorId,
    path: draft.path,
    stops,
    turns: draft.turns.map((t) => ({ ...t, fraction: nearestFraction(draft.path, [t.lng, t.lat]) })).sort((a, b) => a.fraction - b.fraction),
    isLoop: draft.isLoop,
    minFare: draft.minFare,
    maxFare: Math.max(draft.minFare, draft.maxFare),
    firstTrip: draft.firstTrip,
    lastTrip: draft.lastTrip,
    frequencyMin: draft.frequencyMin,
    status: publishNow ? 'published' : 'pending',
    verification: publishNow ? 'operator' : 'reported',
    createdBy: 'me',
  }
  d.routes.push(route)
  if (draft.operatorId) log(draft.operatorId, 'route_submitted', route.name)
  commit()
  return route
}

export async function listMyRoutes(): Promise<Route[]> {
  await delay()
  return db().routes.filter((r) => r.createdBy === 'me')
}

// ---------- Operator: team, activity log, dashboard, CSV import ----------
function log(operatorId: string, action: ActivityAction, target: string) {
  const d = db()
  d.activity = [{ id: uid('ac'), operatorId, at: Date.now(), actor: 'me', action, target }, ...(d.activity ?? [])].slice(0, 300)
}

/** Seeds an owner for every organization (and a small team for the demo cooperative) the first time team data is read. */
function ownerFor(o: Operator): StaffMember {
  return {
    id: `st-${o.id}-owner`,
    operatorId: o.id,
    name: o.contact,
    email: `${o.contact.toLowerCase().replace(/[^a-z]+/g, '.')}@example.org`,
    role: 'owner',
    status: 'active',
  }
}

/** Makes sure every organization has an owner, and seeds a small demo team and history the first time. */
function ensureStaff() {
  const d = db()
  let changed = false
  if (!d.staff) {
    d.staff = []
    d.staff.push(
      { id: 'st-coop-admin', operatorId: 'op-coop', name: 'Liza Ramos', email: 'liza.ramos@example.org', role: 'admin', status: 'active' },
      { id: 'st-coop-disp', operatorId: 'op-coop', name: 'Ben Cruz', email: 'ben.cruz@example.org', role: 'dispatcher', status: 'invited' },
    )
    const now = Date.now()
    d.activity = [
      { id: 'ac-seed-1', operatorId: 'op-coop', at: now - 3_600_000, actor: 'Liza Ramos', action: 'vehicle_approved', target: 'DEM 1003' },
      { id: 'ac-seed-2', operatorId: 'op-coop', at: now - 18_000_000, actor: 'Aling Marites', action: 'driver_added', target: 'Lito Mendoza' },
      { id: 'ac-seed-3', operatorId: 'op-coop', at: now - 90_000_000, actor: 'Aling Marites', action: 'route_submitted', target: 'Dasmariñas – Silang' },
      ...(d.activity ?? []),
    ]
    changed = true
  }
  for (const o of d.operators) {
    if (!d.staff.some((x) => x.operatorId === o.id && x.role === 'owner')) {
      d.staff.unshift(ownerFor(o))
      changed = true
    }
  }
  if (changed) commit()
}

export async function listStaff(operatorId: string): Promise<StaffMember[]> {
  await delay(80)
  ensureStaff()
  return db().staff!.filter((s) => s.operatorId === operatorId)
}

export async function inviteStaff(operatorId: string, name: string, email: string, role: StaffRole): Promise<void> {
  await delay(150)
  ensureStaff()
  db().staff!.push({ id: uid('st'), operatorId, name, email, role, status: 'invited' })
  log(operatorId, 'staff_invited', name)
  commit()
}

export async function setStaffRole(id: string, role: StaffRole): Promise<void> {
  await delay(100)
  ensureStaff()
  const m = db().staff!.find((x) => x.id === id)
  if (!m || m.role === 'owner') return
  m.role = role
  log(m.operatorId, 'staff_role', `${m.name} → ${role}`)
  commit()
}

export async function removeStaff(id: string): Promise<void> {
  await delay(100)
  ensureStaff()
  const d = db()
  const m = d.staff!.find((x) => x.id === id)
  if (!m || m.role === 'owner') return
  d.staff = d.staff!.filter((x) => x.id !== id)
  log(m.operatorId, 'staff_removed', m.name)
  commit()
}

export async function listActivity(operatorId: string): Promise<ActivityEntry[]> {
  await delay(80)
  ensureStaff()
  return (db().activity ?? []).filter((a) => a.operatorId === operatorId).sort((a, b) => b.at - a.at)
}

export interface Attention {
  pendingVehicles: number
  requests: number
  invites: number
  unassigned: number
  flags: { id: string; reason: string; target: string; details: string }[]
}

export async function getAttention(operatorId: string): Promise<Attention> {
  await delay(100)
  const d = db()
  const vehicles = d.vehicles.filter((v) => v.operatorId === operatorId)
  const drivers = d.drivers.filter((x) => x.operatorId === operatorId)
  const own = new Set(vehicles.map((v) => v.id))
  const ownRoutes = new Set(d.routes.filter((r) => r.operatorId === operatorId).map((r) => r.id))
  return {
    pendingVehicles: vehicles.filter((v) => v.status === 'pending').length,
    requests: drivers.filter((x) => x.status === 'requested').length,
    invites: drivers.filter((x) => x.status === 'invited').length,
    unassigned: vehicles.filter((v) => v.status === 'approved' && v.driverIds.length === 0).length,
    flags: d.flags
      .filter((f) => (f.targetType === 'vehicle' ? own.has(f.targetId) : ownRoutes.has(f.targetId)))
      .map((f) => ({
        id: f.id,
        reason: f.reason,
        details: f.details,
        target:
          f.targetType === 'vehicle'
            ? (vehicles.find((v) => v.id === f.targetId)?.plate ?? f.targetId)
            : (d.routes.find((r) => r.id === f.targetId)?.code ?? f.targetId),
      })),
  }
}

export async function importDrivers(operatorId: string, rows: { name: string; phone: string }[]): Promise<number> {
  await delay(250)
  const d = db()
  rows.slice(0, 500).forEach((r) => d.drivers.push({ id: uid('drv'), operatorId, name: r.name, phone: r.phone, status: 'active' }))
  log(operatorId, 'import_drivers', String(Math.min(rows.length, 500)))
  commit()
  return Math.min(rows.length, 500)
}

export async function importVehicles(operatorId: string, rows: { plate: string; kind: VehicleKind; capacity: number }[]): Promise<number> {
  await delay(250)
  const d = db()
  rows
    .slice(0, 500)
    .forEach((r) => d.vehicles.push({ id: uid('v'), operatorId, kind: r.kind, plate: r.plate, capacity: r.capacity, driverIds: [], status: 'pending' }))
  log(operatorId, 'import_vehicles', String(Math.min(rows.length, 500)))
  commit()
  return Math.min(rows.length, 500)
}

/** Contributor: answer a moderator's request for more information and send the route back for review. */
export async function resubmitRoute(id: string): Promise<void> {
  await delay(150)
  const r = db().routes.find((x) => x.id === id)
  if (r && r.status === 'needs_info') {
    r.status = 'pending'
    r.modNote = undefined
    commit()
  }
}

// ---------- Reputation and badges ----------
export const POINTS = { route: 5, approved: 50, review: 3, report: 2 } as const
export const LEVELS: { id: LevelId; min: number }[] = [
  { id: 'newcomer', min: 0 },
  { id: 'contributor', min: 25 },
  { id: 'mapper', min: 100 },
  { id: 'trusted', min: 250 },
]

/** Reputation is derived from what the user has actually done, so it can never drift out of sync. */
export async function getReputation(): Promise<Reputation> {
  await delay(100)
  const d = db()
  const mine = d.routes.filter((r) => r.createdBy === 'me' && r.status !== 'rejected')
  const routes = mine.length
  const approved = mine.filter((r) => r.status === 'published').length
  const reviews = (d.userReviews ?? []).length
  const reports = d.userReports.length
  const points = routes * POINTS.route + approved * POINTS.approved + reviews * POINTS.review + reports * POINTS.report
  let idx = 0
  LEVELS.forEach((l, i) => {
    if (points >= l.min) idx = i
  })
  const nextLevel = LEVELS[idx + 1]
  const cur = LEVELS[idx]
  const badge = (id: BadgeId, have: number, goal: number) => ({ id, have: Math.min(have, goal), goal, earned: have >= goal })
  return {
    points,
    level: cur.id,
    next: nextLevel
      ? { level: nextLevel.id, need: nextLevel.min - points, pct: Math.round(((points - cur.min) / (nextLevel.min - cur.min)) * 100) }
      : undefined,
    breakdown: { routes, approved, reviews, reports },
    badges: [
      badge('firstRoute', routes, 1),
      badge('approved', approved, 1),
      badge('master', approved, 3),
      badge('voice', reviews, 3),
      badge('eyes', reports, 3),
      badge('trusted', points, LEVELS[3].min),
    ],
  }
}

// ---------- Saved places and recent searches (this device) ----------
export async function listSaved(): Promise<SavedPlace[]> {
  await delay(40)
  return db().saved ?? []
}

/** Home and Work hold one place each; saving another replaces it. */
export async function savePlace(placeId: string, kind: SavedPlace['kind']): Promise<void> {
  await delay(60)
  const d = db()
  const rest = (d.saved ?? []).filter((x) => x.placeId !== placeId && (kind === 'other' || x.kind !== kind))
  d.saved = [...rest, { id: uid('sv'), placeId, kind }]
  commit()
}

export async function removeSaved(id: string): Promise<void> {
  await delay(40)
  const d = db()
  d.saved = (d.saved ?? []).filter((x) => x.id !== id)
  commit()
}

export async function listRecent(): Promise<RecentSearch[]> {
  await delay(40)
  return db().recent ?? []
}

export async function addRecent(from: string, to: string): Promise<void> {
  const d = db()
  d.recent = [{ from, to, at: Date.now() }, ...(d.recent ?? []).filter((r) => !(r.from === from && r.to === to))].slice(0, 5)
  commit()
}

export async function clearRecent(): Promise<void> {
  db().recent = []
  commit()
}

// ---------- Regions and moderator assignment ----------
const norm = (x: string) =>
  x
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[^a-z0-9]+/g, ' ')
    .trim()
const hasWord = (text: string, word: string) => ` ${norm(text)} `.includes(` ${norm(word)} `)

function regionOfText(text: string, regions: Region[]): string | undefined {
  return regions.find((r) => r.cities.some((c) => hasWord(text, c)))?.id
}

/** A route belongs to every region it touches, judged by the town names in its route name and stop names. */
function regionsOfRoute(route: Route, places: Place[], regions: Region[]): string[] {
  const names = [route.name, ...route.stops.map((s) => places.find((p) => p.id === s.placeId)?.name ?? '')]
  return regions.filter((r) => names.some((n) => r.cities.some((c) => hasWord(n, c)))).map((r) => r.id)
}

/** Organizations match on their region text or their name. */
function regionOfOperator(o: Operator, regions: Region[]): string | undefined {
  return regionOfText(`${o.region} ${o.name}`, regions)
}

function ensureRegions() {
  const d = db()
  if (d.regions) return
  d.moderators = [
    { id: 'mod-ana', name: 'Ana Reyes', email: 'ana.reyes@example.org' },
    { id: 'mod-ben', name: 'Ben Santos', email: 'ben.santos@example.org' },
    { id: 'mod-carla', name: 'Carla Dizon', email: 'carla.dizon@example.org' },
  ]
  d.regions = [
    { id: 'rg-dasma', name: 'Dasmariñas and Silang', cities: ['Dasmariñas', 'Dasma', 'Salawag', 'Burol', 'Silang'], moderatorIds: ['mod-ana', 'mod-ben'] },
    {
      id: 'rg-gentri',
      name: 'General Trias and Carmona',
      cities: ['General Trias', 'Gen Trias', 'Gentri', 'Carmona', 'GMA', 'General Mariano Alvarez'],
      moderatorIds: ['mod-carla'],
    },
    { id: 'rg-trece', name: 'Trece Martires and Tagaytay', cities: ['Trece Martires', 'Tagaytay', 'Indang', 'Kawayan'], moderatorIds: [] },
  ]
  commit()
}

export interface RegionInfo extends Region {
  moderators: ModeratorUser[]
  published: number
  pending: number
  organizations: number
}

export interface RegionsData {
  regions: RegionInfo[]
  moderators: ModeratorUser[]
  /** Routes and organizations that match no region. */
  outside: number
}

export async function listRegions(): Promise<RegionsData> {
  await delay(100)
  ensureRegions()
  const d = db()
  const regions = d.regions!
  const moderators = d.moderators!
  const routeRegions = (r: Route) => regionsOfRoute(r, d.places, regions)
  const outside = d.routes.filter((r) => routeRegions(r).length === 0).length + d.operators.filter((o) => !regionOfOperator(o, regions)).length
  return {
    moderators,
    outside,
    regions: regions.map((rg) => ({
      ...rg,
      moderators: rg.moderatorIds.map((id) => moderators.find((m) => m.id === id)).filter(Boolean) as ModeratorUser[],
      published: d.routes.filter((r) => r.status === 'published' && routeRegions(r).includes(rg.id)).length,
      pending:
        d.routes.filter((r) => (r.status === 'pending' || r.status === 'needs_info') && routeRegions(r).includes(rg.id)).length +
        d.operators.filter((o) => o.status === 'pending' && regionOfOperator(o, regions) === rg.id).length,
      organizations: d.operators.filter((o) => regionOfOperator(o, regions) === rg.id).length,
    })),
  }
}

export async function listRegionOptions(): Promise<{ id: string; name: string }[]> {
  await delay(40)
  ensureRegions()
  return db().regions!.map((r) => ({ id: r.id, name: r.name }))
}

export async function assignModerator(regionId: string, moderatorId: string): Promise<void> {
  await delay(100)
  ensureRegions()
  const d = db()
  const rg = d.regions!.find((r) => r.id === regionId)
  const m = d.moderators!.find((x) => x.id === moderatorId)
  if (!rg || !m || rg.moderatorIds.includes(moderatorId)) return
  rg.moderatorIds = [...rg.moderatorIds, moderatorId]
  audit('mod_assigned', `${m.name} (${rg.name})`)
  commit()
}

export async function unassignModerator(regionId: string, moderatorId: string): Promise<void> {
  await delay(100)
  ensureRegions()
  const d = db()
  const rg = d.regions!.find((r) => r.id === regionId)
  const m = d.moderators!.find((x) => x.id === moderatorId)
  if (!rg || !m) return
  rg.moderatorIds = rg.moderatorIds.filter((x) => x !== moderatorId)
  audit('mod_unassigned', `${m.name} (${rg.name})`)
  commit()
}

export type AddRegionResult = { ok: true } | { ok: false; error: 'empty' | 'dup' | 'town'; towns?: string[] }

export async function addRegion(name: string, cities: string[]): Promise<AddRegionResult> {
  await delay(120)
  ensureRegions()
  const d = db()
  const clean = cities.map((c) => c.trim()).filter(Boolean)
  if (!name.trim() || clean.length === 0) return { ok: false, error: 'empty' }
  if (d.regions!.some((r) => norm(r.name) === norm(name))) return { ok: false, error: 'dup' }
  const taken = clean.filter((c) => d.regions!.some((r) => r.cities.some((x) => norm(x) === norm(c))))
  if (taken.length > 0) return { ok: false, error: 'town', towns: taken }
  d.regions!.push({ id: uid('rg'), name: name.trim(), cities: clean, moderatorIds: [] })
  audit('region_added', name.trim())
  commit()
  return { ok: true }
}

export async function removeRegion(id: string): Promise<void> {
  await delay(100)
  ensureRegions()
  const d = db()
  const rg = d.regions!.find((r) => r.id === id)
  if (!rg) return
  d.regions = d.regions!.filter((r) => r.id !== id)
  audit('region_removed', rg.name)
  commit()
}
