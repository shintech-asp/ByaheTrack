import { useSyncExternalStore } from 'react'
import type {
  ActivityEntry,
  ModeratorUser,
  Region,
  RecentSearch,
  SavedPlace,
  TripSummary,
  AuditEntry,
  Driver,
  Flag,
  Operator,
  Place,
  Report,
  Review,
  Route,
  StaffMember,
  Trip,
  Vehicle,
} from '../types'
import { nearestFraction } from '../lib/geo'
import { seedReviews } from './reviews'
import { AUTO_TRIP_VEHICLES, places as seedPlaces, seedDrivers, seedOperators, seedReports, seedRoutes, seedVehicles } from './seed'

const KEY = 'biyahetrack.db.v9'

interface Persisted {
  operators: Operator[]
  drivers: Driver[]
  vehicles: Vehicle[]
  routes: Route[]
  places: Place[]
  userReports: Report[]
  userTrips?: Trip[]
  userReviews?: Review[]
  /** Ids of sample reviews a moderator removed. */
  removedReviews?: string[]
  flags: Flag[]
  audit?: AuditEntry[]
  staff?: StaffMember[]
  saved?: SavedPlace[]
  regions?: Region[]
  moderators?: ModeratorUser[]
  recent?: RecentSearch[]
  tripSummaries?: TripSummary[]
  activity?: ActivityEntry[]
}

export interface Db extends Persisted {
  trips: Trip[]
  /** Seeded reports (regenerated on each load so they stay recent) plus user reports. */
  reports: Report[]
  /** Sample reviews (regenerated on each load) plus the user's own, minus removed ones. */
  reviews: Review[]
}

function seed(): Persisted {
  const routes = seedRoutes()
  const base = routes.find((r) => r.id === 'r-jeep-3')
  // Demo moderation queue: a contributor route that partly follows DS-J3 and then extends past Trece Martires,
  // plus the contributor's own route that a moderator already sent back for more information.
  if (base) {
    const cut = base.path.slice(Math.floor(base.path.length * 0.4))
    const end = cut[cut.length - 1]
    const path = [
      ...cut,
      ...[
        [0, -0.02],
        [0.004, -0.04],
        [0.009, -0.06],
        [0.012, -0.08],
      ].map(([x, y]) => [end[0] + x, end[1] + y] as typeof end),
    ]
    const stops = base.stops.slice(-2).map((st) => {
      const pl = seedPlaces.find((x) => x.id === st.placeId)
      return { ...st, fraction: pl ? nearestFraction(path, [pl.lng, pl.lat]) : st.fraction }
    })
    routes.push({
      ...base,
      id: 'r-proposed-1',
      code: 'TRE-77',
      name: 'Trece Martires – Indang (proposed)',
      path,
      stops,
      turns: [],
      operatorId: undefined,
      status: 'pending',
      verification: 'reported',
      createdBy: 'contrib-seed',
    })
  }
  const draft = routes.find((r) => r.id === 'r-jeep-5')
  if (draft) {
    routes.push({
      ...draft,
      id: 'r-proposed-2',
      code: 'SAL-81',
      name: 'Salawag shuttle loop (draft)',
      operatorId: undefined,
      status: 'needs_info',
      modNote: 'Please name the stops and add the turn points.',
      turns: [],
      verification: 'reported',
      createdBy: 'me',
    })
  }
  return {
    operators: seedOperators.map((o) => ({ ...o })),
    drivers: seedDrivers.map((d) => ({ ...d })),
    vehicles: seedVehicles.map((v) => ({ ...v, driverIds: [...v.driverIds] })),
    routes,
    places: seedPlaces.map((p) => ({ ...p })),
    userReports: [],
    audit: [
      { id: 'au-seed-1', at: Date.now() - 86_400_000, action: 'org_verified', target: 'Dasma–Silang Jeepney Cooperative' },
      { id: 'au-seed-2', at: Date.now() - 90_000_000, action: 'route_approved', target: 'DS-J2 Dasmariñas – General Trias' },
    ],
    flags: [
      {
        id: 'fl-seed-1',
        targetType: 'route',
        targetId: 'r-jeep-4',
        reason: 'Wrong stop name',
        details: 'The Carmona stop is labelled differently on site.',
        at: Date.now() - 3_600_000,
      },
      {
        id: 'fl-seed-2',
        targetType: 'vehicle',
        targetId: 'v-j2',
        reason: 'Seat status looks wrong',
        details: 'Shows empty but the jeepney was packed.',
        at: Date.now() - 7_200_000,
      },
    ],
  }
}

function buildReviews(p: Persisted, now: number): Review[] {
  const removed = new Set(p.removedReviews ?? [])
  return [
    ...(p.userReviews ?? []),
    ...seedReviews(
      p.routes.map((r) => r.id),
      now,
    ).filter((r) => !removed.has(r.id)),
  ].sort((a, b) => b.at - a.at)
}

function hydrate(p: Persisted): Db {
  const now = Date.now()
  const trips: Trip[] = AUTO_TRIP_VEHICLES.filter((id) => p.vehicles.some((v) => v.id === id && v.status === 'approved')).map((vehicleId) => ({
    vehicleId,
    startedAt: now,
    paused: false,
    seat: 'empty',
    auto: true,
  }))
  return { ...p, trips: [...trips, ...(p.userTrips ?? [])], reports: [...seedReports(now), ...p.userReports], reviews: buildReviews(p, now) }
}

function load(): Db {
  try {
    const raw = localStorage.getItem(KEY)
    if (raw) return hydrate(JSON.parse(raw) as Persisted)
  } catch {
    /* fall through to seed data */
  }
  return hydrate(seed())
}

let state: Db = load()
let version = 0
const listeners = new Set<() => void>()

export const db = (): Db => state

function persist() {
  const { trips, reports: _reports, reviews: _reviews, ...rest } = state
  void _reports
  void _reviews
  try {
    localStorage.setItem(KEY, JSON.stringify({ ...rest, userTrips: trips.filter((t) => !t.auto) }))
  } catch {
    /* storage may be full or blocked; the demo still works in memory */
  }
}

/** Call after mutating db(). Saves, bumps the version and notifies subscribers. */
export function commit() {
  state.reports = [...state.reports.filter((r) => !state.userReports.includes(r) && seedIds.has(r.id)), ...state.userReports]
  state.reviews = buildReviews(state, Date.now())
  persist()
  version++
  listeners.forEach((fn) => fn())
}

const seedIds = new Set(seedReports(0).map((r) => r.id))

export function resetDemo() {
  localStorage.removeItem(KEY)
  state = hydrate(seed())
  version++
  listeners.forEach((fn) => fn())
}

function subscribe(fn: () => void) {
  listeners.add(fn)
  return () => {
    listeners.delete(fn)
  }
}

export function useDbVersion(): number {
  return useSyncExternalStore(subscribe, () => version)
}
