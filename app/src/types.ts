export type Role = 'commuter' | 'driver' | 'operator' | 'contributor' | 'moderator'
export type Lang = 'en' | 'fil'
export type VehicleKind = 'jeepney' | 'uv' | 'bus' | 'tricycle'
export type SeatStatus = 'empty' | 'filling' | 'full'
export type Verification = 'reported' | 'community' | 'official' | 'operator'
export type LngLat = [number, number]

export interface Place {
  id: string
  name: string
  type: 'terminal' | 'stop' | 'landmark' | 'station'
  lng: number
  lat: number
}

export interface RouteStop {
  placeId: string
  minutes: number
  fraction: number
}

export interface TurnPoint {
  lng: number
  lat: number
  label: string
  fraction: number
}

export interface Route {
  id: string
  code: string
  name: string
  kind: VehicleKind
  operatorId?: string
  path: LngLat[]
  stops: RouteStop[]
  turns: TurnPoint[]
  isLoop: boolean
  minFare: number
  maxFare: number
  firstTrip: string
  lastTrip: string
  frequencyMin: number
  status: 'published' | 'pending' | 'rejected' | 'needs_info'
  /** Note a moderator left when asking the contributor for more information. */
  modNote?: string
  verification: Verification
  createdBy?: string
}

export type OperatorType = 'toda' | 'jeepney_coop' | 'bus_company' | 'other'

export interface Operator {
  id: string
  name: string
  type: OperatorType
  region: string
  contact: string
  status: 'pending' | 'verified' | 'suspended'
}

export interface Driver {
  id: string
  operatorId: string
  name: string
  phone: string
  status: 'invited' | 'requested' | 'active' | 'removed'
  inviteCode?: string
  consentAt?: number
}

export interface Vehicle {
  id: string
  operatorId: string
  kind: VehicleKind
  plate: string
  capacity: number
  routeId?: string
  driverIds: string[]
  status: 'pending' | 'approved' | 'suspended'
}

export interface Trip {
  vehicleId: string
  driverId?: string
  startedAt: number
  paused: boolean
  seat: SeatStatus
  auto: boolean
  startFrac?: number
  /** Seat status changes, used for the trip summary. */
  seatLog?: { seat: SeatStatus; at: number }[]
  pausedMs?: number
  pausedAt?: number
}

export interface Report {
  id: string
  routeId: string
  placeId: string
  seat: SeatStatus | 'none'
  queue: 'none' | 'short' | 'long'
  departureMin?: number
  reputation: number
  at: number
}

export interface Flag {
  id: string
  targetType: 'route' | 'vehicle'
  targetId: string
  reason: string
  details: string
  at: number
}

export interface LiveVehicle {
  vehicleId: string
  routeId: string
  kind: VehicleKind
  lng: number
  lat: number
  frac: number
  dir: 1 | -1
  seat: SeatStatus
  paused: boolean
  /** Held at a red (or about-to-be-red) traffic light. */
  waiting?: boolean
  /** Live traffic where the vehicle is, when Mapbox reports congestion or slow speeds there. */
  traffic?: 'low' | 'moderate' | 'heavy' | 'severe'
  lastSeen: number
}

export type Freshness = 'fresh' | 'stale' | 'hidden'
export type AvailabilityLevel = 'many' | 'few' | 'none' | 'norecent'

/** A commuter's thumbs up or down on a route, with an optional comment. */
export interface Review {
  id: string
  routeId: string
  author: string
  vote: 'up' | 'down'
  comment: string
  at: number
  /** True for reviews written in this app (not sample data). */
  mine?: boolean
}

export type AuditAction =
  | 'route_approved'
  | 'route_rejected'
  | 'route_info'
  | 'org_verified'
  | 'org_suspended'
  | 'review_removed'
  | 'flag_dismissed'
  | 'region_added'
  | 'region_removed'
  | 'mod_assigned'
  | 'mod_unassigned'

export interface AuditEntry {
  id: string
  at: number
  action: AuditAction
  target: string
  note?: string
}

export type StaffRole = 'owner' | 'admin' | 'dispatcher'

export interface StaffMember {
  id: string
  operatorId: string
  name: string
  email: string
  role: StaffRole
  status: 'active' | 'invited'
}

export type ActivityAction =
  | 'driver_added'
  | 'driver_invited'
  | 'driver_approved'
  | 'driver_removed'
  | 'driver_declined'
  | 'vehicle_added'
  | 'vehicle_approved'
  | 'vehicle_suspended'
  | 'vehicle_reinstated'
  | 'route_submitted'
  | 'staff_invited'
  | 'staff_role'
  | 'staff_removed'
  | 'import_drivers'
  | 'import_vehicles'

export interface ActivityEntry {
  id: string
  operatorId: string
  at: number
  actor: string
  action: ActivityAction
  target: string
}

export type LevelId = 'newcomer' | 'contributor' | 'mapper' | 'trusted'
export type BadgeId = 'firstRoute' | 'approved' | 'master' | 'voice' | 'eyes' | 'trusted'

export interface Reputation {
  points: number
  level: LevelId
  /** Next level and the points still needed for it. Absent at the top level. */
  next?: { level: LevelId; need: number; pct: number }
  breakdown: { routes: number; approved: number; reviews: number; reports: number }
  badges: { id: BadgeId; earned: boolean; have: number; goal: number }[]
}

export interface SavedPlace {
  id: string
  placeId: string
  kind: 'home' | 'work' | 'other'
}

export interface RecentSearch {
  from: string
  to: string
  at: number
}

export interface TripSummary {
  id: string
  driverId: string
  vehicleId: string
  plate: string
  routeCode: string
  routeName: string
  kind: VehicleKind
  startedAt: number
  endedAt: number
  movingMs: number
  pausedMs: number
  km: number
  stopsPassed: number
  stopsTotal: number
  seatMs: Record<SeatStatus, number>
}

export interface Region {
  id: string
  name: string
  /** Towns and cities this region covers. Routes and organizations are matched to a region by these names. */
  cities: string[]
  moderatorIds: string[]
}

export interface ModeratorUser {
  id: string
  name: string
  email: string
}
