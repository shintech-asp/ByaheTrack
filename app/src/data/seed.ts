import { nearestFraction, pathLength, pointAt } from '../lib/geo'
import { SNAPPED } from './snapped'
import type { Driver, LngLat, Operator, Place, Report, Route, Vehicle, VehicleKind } from '../types'

/** Typical real-world speeds (m/s), used for travel-time estimates. */
export const SPEED_MPS: Record<VehicleKind, number> = { jeepney: 6.5, uv: 9, bus: 8, tricycle: 4.5 }

// All coordinates are illustrative, not surveyed. This is sample data.
/** The hand-drawn points below are snapped to real roads by scripts/snap-seed.mjs; the snapped line wins. */
const snapped = (name: string, raw: LngLat[]): LngLat[] => SNAPPED[name] ?? raw

const mainPath: LngLat[] = snapped('main', [
  [120.94417, 14.32243],
  [120.95657, 14.30146],
  [120.97099, 14.22273],
])

const busPath: LngLat[] = snapped('bus', [
  [120.94417, 14.32243],
  [120.93658, 14.42901],
])

const todaPath: LngLat[] = snapped('toda', [
  [120.98168, 14.34506],
  [120.98025, 14.35047],
  [120.97953, 14.34456],
  [120.98168, 14.34506],
])

const rawPlaces: Place[] = [
  // Coordinates are real landmark positions (Mapbox Search Box). Stops are later moved onto their route's line.
  { id: 'p-market', name: 'Dasmariñas Public Market', type: 'terminal', lng: 120.94417, lat: 14.32243 },
  { id: 'p-sm', name: 'SM City Dasmariñas', type: 'landmark', lng: 120.95657, lat: 14.30146 },
  { id: 'p-silangpob', name: 'Silang Church', type: 'landmark', lng: 120.97433, lat: 14.22406 },
  { id: 'p-silang', name: 'Silang Public Market', type: 'terminal', lng: 120.97099, lat: 14.22273 },
  { id: 'p-toda-chapel', name: 'Mabuhay Homes Chapel', type: 'stop', lng: 120.97953, lat: 14.34456 },
  { id: 'p-toda-hall', name: 'Salawag Barangay Hall', type: 'stop', lng: 120.98168, lat: 14.34506 },
  { id: 'p-toda-church', name: 'Salawag Church of Christ', type: 'landmark', lng: 120.98025, lat: 14.35047 },
  { id: 'p-anabu', name: 'Anabu Crossing', type: 'stop', lng: 120.93945, lat: 14.38528 },
  { id: 'p-imus', name: 'Imus Plaza', type: 'terminal', lng: 120.93658, lat: 14.42901 },
  { id: 'p-bacoor', name: 'Bacoor Crossing', type: 'terminal', lng: 120.95595, lat: 14.45181 },
  { id: 'p-gentri', name: 'General Trias Public Market', type: 'terminal', lng: 120.87827, lat: 14.38753 },
  { id: 'p-pasong', name: 'Pasong Camachile II', type: 'stop', lng: 120.89986, lat: 14.35473 },
  { id: 'p-trece', name: 'Trece Martires City Hall', type: 'terminal', lng: 120.87041, lat: 14.28132 },
  { id: 'p-kawayan', name: "Governor's Drive Junction", type: 'stop', lng: 120.90668, lat: 14.29169 },
  { id: 'p-gma', name: 'General Mariano Alvarez', type: 'stop', lng: 121.01108, lat: 14.30214 },
  { id: 'p-carmona', name: 'Carmona Public Market', type: 'terminal', lng: 121.0573, lat: 14.31364 },
  { id: 'p-tagaytay', name: 'Tagaytay Rotunda', type: 'terminal', lng: 120.96192, lat: 14.11529 },
  { id: 'p-imus-cath', name: 'Imus Cathedral', type: 'landmark', lng: 120.93606, lat: 14.42972 },
  { id: 'p-imus-mkt', name: 'Imus Public Market', type: 'stop', lng: 120.94115, lat: 14.42304 },
  { id: 'p-silang-mkt', name: 'Silang Municipal Hall', type: 'stop', lng: 120.97471, lat: 14.22331 },
]

function stopsFor(path: LngLat[], placeIds: string[], totalMinutes: number) {
  return placeIds.map((id) => {
    const p = places.find((x) => x.id === id)!
    const fraction = nearestFraction(path, [p.lng, p.lat])
    return { placeId: id, fraction, minutes: Math.round(fraction * totalMinutes) }
  })
}

function turnsFor(path: LngLat[], turns: { lng: number; lat: number; label: string }[]) {
  return turns.map((t) => ({ ...t, fraction: nearestFraction(path, [t.lng, t.lat]) }))
}

function baseRoutes(): Route[] {
  const jeepMinutes = Math.round(pathLength(mainPath) / (SPEED_MPS.jeepney * 60))
  return [
    {
      id: 'r-jeep-1',
      code: 'DS-J1',
      name: 'Dasmariñas – Silang',
      kind: 'jeepney',
      operatorId: 'op-coop',
      path: mainPath,
      stops: stopsFor(mainPath, ['p-market', 'p-sm', 'p-silang'], jeepMinutes),
      turns: [],
      isLoop: false,
      minFare: 13,
      maxFare: 35,
      firstTrip: '04:30',
      lastTrip: '21:00',
      frequencyMin: 8,
      status: 'published',
      verification: 'community',
    },
    {
      id: 'r-uv-1',
      code: 'DS-UV1',
      name: 'Dasmariñas – Silang',
      kind: 'uv',
      operatorId: 'op-uv',
      path: mainPath,
      stops: stopsFor(mainPath, ['p-market', 'p-sm', 'p-silang'], 28),
      turns: [],
      isLoop: false,
      minFare: 40,
      maxFare: 60,
      firstTrip: '05:00',
      lastTrip: '20:00',
      frequencyMin: 20,
      status: 'published',
      verification: 'reported',
    },
    {
      id: 'r-toda-1',
      code: 'SAL-T1',
      name: 'Salawag TODA loop',
      kind: 'tricycle',
      operatorId: 'op-toda',
      path: todaPath,
      stops: stopsFor(todaPath, ['p-toda-hall', 'p-toda-church', 'p-toda-chapel'], 8),
      turns: turnsFor(todaPath, [
        { lng: 120.98025, lat: 14.35047, label: 'Turn at the church' },
        { lng: 120.97953, lat: 14.34456, label: 'Turn at the chapel' },
        { lng: 120.98168, lat: 14.34506, label: 'Turn at the barangay hall' },
      ]),
      isLoop: true,
      minFare: 20,
      maxFare: 40,
      firstTrip: '05:00',
      lastTrip: '22:00',
      frequencyMin: 5,
      status: 'published',
      verification: 'community',
    },
    {
      id: 'r-bus-1',
      code: 'DI-B1',
      name: 'Dasmariñas – Imus',
      kind: 'bus',
      operatorId: 'op-bus',
      path: busPath,
      stops: stopsFor(busPath, ['p-market', 'p-anabu', 'p-imus'], 40),
      turns: [],
      isLoop: false,
      minFare: 20,
      maxFare: 35,
      firstTrip: '04:00',
      lastTrip: '22:00',
      frequencyMin: 12,
      status: 'published',
      verification: 'official',
    },
  ]
}

const baseOperators: Operator[] = [
  { id: 'op-coop', name: 'Dasma–Silang Jeepney Cooperative', type: 'jeepney_coop', region: 'Dasmariñas, Cavite', contact: 'Aling Marites', status: 'verified' },
  { id: 'op-uv', name: 'Silang UV Express Association', type: 'other', region: 'Silang, Cavite', contact: 'Mang Dodong', status: 'verified' },
  { id: 'op-toda', name: 'Salawag TODA', type: 'toda', region: 'Dasmariñas, Cavite', contact: 'Kap. Nilo', status: 'verified' },
  { id: 'op-bus', name: 'Southline Bus Co.', type: 'bus_company', region: 'Cavite', contact: 'Ms. Reyes', status: 'verified' },
  { id: 'op-pending', name: 'Burol TODA', type: 'toda', region: 'Dasmariñas, Cavite', contact: 'Mang Jun', status: 'pending' },
]

const baseDrivers: Driver[] = [
  { id: 'drv-1', operatorId: 'op-coop', name: 'Ramon Dela Cruz', phone: '0917 000 0001', status: 'active' },
  { id: 'drv-2', operatorId: 'op-coop', name: 'Lito Mendoza', phone: '0917 000 0002', status: 'active' },
  { id: 'drv-3', operatorId: 'op-coop', name: '', phone: '', status: 'invited', inviteCode: 'COOP-2026' },
  { id: 'drv-4', operatorId: 'op-uv', name: 'Arnel Pascual', phone: '0917 000 0004', status: 'active' },
  { id: 'drv-5', operatorId: 'op-toda', name: 'Joel Villanueva', phone: '0917 000 0005', status: 'active' },
  { id: 'drv-6', operatorId: 'op-toda', name: 'Mario Tolentino', phone: '0917 000 0006', status: 'active' },
  { id: 'drv-7', operatorId: 'op-bus', name: 'Cesar Lopez', phone: '0917 000 0007', status: 'active' },
  { id: 'drv-8', operatorId: 'op-coop', name: 'Nene Ramos', phone: '0917 000 0008', status: 'requested' },
]

const baseVehicles: Vehicle[] = [
  { id: 'v-j1', operatorId: 'op-coop', kind: 'jeepney', plate: 'DEM 1001', capacity: 22, routeId: 'r-jeep-1', driverIds: ['drv-1'], status: 'approved' },
  { id: 'v-j2', operatorId: 'op-coop', kind: 'jeepney', plate: 'DEM 1002', capacity: 22, routeId: 'r-jeep-1', driverIds: ['drv-2'], status: 'approved' },
  { id: 'v-j3', operatorId: 'op-coop', kind: 'jeepney', plate: 'DEM 1003', capacity: 22, routeId: 'r-jeep-1', driverIds: [], status: 'approved' },
  { id: 'v-j4', operatorId: 'op-coop', kind: 'jeepney', plate: 'DEM 1004', capacity: 20, routeId: 'r-jeep-1', driverIds: [], status: 'pending' },
  { id: 'v-u1', operatorId: 'op-uv', kind: 'uv', plate: 'DEM 2001', capacity: 14, routeId: 'r-uv-1', driverIds: ['drv-4'], status: 'approved' },
  { id: 'v-t1', operatorId: 'op-toda', kind: 'tricycle', plate: 'TRI 3001', capacity: 3, routeId: 'r-toda-1', driverIds: ['drv-5'], status: 'approved' },
  { id: 'v-t2', operatorId: 'op-toda', kind: 'tricycle', plate: 'TRI 3002', capacity: 3, routeId: 'r-toda-1', driverIds: ['drv-6'], status: 'approved' },
  { id: 'v-b1', operatorId: 'op-bus', kind: 'bus', plate: 'BUS 4001', capacity: 50, routeId: 'r-bus-1', driverIds: ['drv-7'], status: 'approved' },
]

/** Vehicles that run automatically in the simulator (v-j3 loses signal on purpose to show stale handling). */
export const AUTO_TRIP_VEHICLES: string[] = ['v-j2', 'v-j3', 'v-u1', 'v-t1', 'v-b1']
export const FLAKY_VEHICLE = 'v-j3'

// ---- More sample data: extra routes, operators and a bigger fleet ----------------------------

const genTriasPath: LngLat[] = snapped('genTrias', [
  [120.94417, 14.32243],
  [120.87827, 14.38753],
])
const trecePath: LngLat[] = snapped('trece', [
  [120.94417, 14.32243],
  [120.87041, 14.28132],
])
const carmonaPath: LngLat[] = snapped('carmona', [
  [120.95657, 14.30146],
  [121.01108, 14.30214],
  [121.0573, 14.31364],
])
const tagaytayUvPath: LngLat[] = snapped('tagaytayUv', [
  [120.97099, 14.22273],
  [120.96192, 14.11529],
])
const tagaytayBusPath: LngLat[] = [...mainPath, ...tagaytayUvPath.slice(1)]
const bacoorPath: LngLat[] = snapped('bacoor', [
  [120.94417, 14.32243],
  [120.93658, 14.42901],
  [120.95595, 14.45181],
])
const imusTodaPath: LngLat[] = snapped('imusToda', [
  [120.93658, 14.42901],
  [120.93606, 14.42972],
  [120.94115, 14.42304],
  [120.93658, 14.42901],
])
const salawagJeepPath: LngLat[] = snapped('salawagJeep', [
  [120.98168, 14.34506],
  [120.94417, 14.32243],
])
const silangTodaPath: LngLat[] = snapped('silangToda', [
  [120.97099, 14.22273],
  [120.97471, 14.22331],
  [120.97433, 14.22406],
  [120.97099, 14.22273],
])

// Stops and terminals sit exactly on their route's snapped line, so pins never float beside the road.
const PLACE_PATH: Record<string, LngLat[]> = {
  'p-market': mainPath,
  'p-sm': mainPath,
  'p-silangpob': silangTodaPath,
  'p-silang': mainPath,
  'p-toda-chapel': todaPath,
  'p-toda-hall': todaPath,
  'p-toda-church': todaPath,
  'p-anabu': busPath,
  'p-imus': busPath,
  'p-bacoor': bacoorPath,
  'p-gentri': genTriasPath,
  'p-pasong': genTriasPath,
  'p-trece': trecePath,
  'p-kawayan': trecePath,
  'p-gma': carmonaPath,
  'p-carmona': carmonaPath,
  'p-tagaytay': tagaytayUvPath,
  'p-imus-cath': imusTodaPath,
  'p-imus-mkt': imusTodaPath,
  'p-silang-mkt': silangTodaPath,
}
export const places: Place[] = rawPlaces.map((pl) => {
  const path = SNAPPED.main ? PLACE_PATH[pl.id] : undefined
  if (!path) return pl
  const [lng, lat] = pointAt(path, nearestFraction(path, [pl.lng, pl.lat]))
  return { ...pl, lng, lat }
})

function minutesFor(path: LngLat[], kind: VehicleKind) {
  return Math.max(4, Math.round(pathLength(path) / (SPEED_MPS[kind] * 60)))
}

function mkRoute(r: {
  id: string
  code: string
  name: string
  kind: VehicleKind
  operatorId: string
  path: LngLat[]
  stops: string[]
  fare: [number, number]
  hours: [string, string]
  every: number
  verification: Route['verification']
  loop?: boolean
  turns?: { lng: number; lat: number; label: string }[]
}): Route {
  return {
    id: r.id,
    code: r.code,
    name: r.name,
    kind: r.kind,
    operatorId: r.operatorId,
    path: r.path,
    stops: stopsFor(r.path, r.stops, minutesFor(r.path, r.kind)),
    turns: r.turns ? turnsFor(r.path, r.turns) : [],
    isLoop: !!r.loop,
    minFare: r.fare[0],
    maxFare: r.fare[1],
    firstTrip: r.hours[0],
    lastTrip: r.hours[1],
    frequencyMin: r.every,
    status: 'published',
    verification: r.verification,
  }
}

export function seedRoutes(): Route[] {
  return [
    ...baseRoutes(),
    mkRoute({
      id: 'r-jeep-2',
      code: 'DS-J2',
      name: 'Dasmariñas – General Trias',
      kind: 'jeepney',
      operatorId: 'op-gentri',
      path: genTriasPath,
      stops: ['p-market', 'p-pasong', 'p-gentri'],
      fare: [13, 30],
      hours: ['04:30', '20:30'],
      every: 10,
      verification: 'community',
    }),
    mkRoute({
      id: 'r-jeep-3',
      code: 'DS-J3',
      name: 'Dasmariñas – Trece Martires',
      kind: 'jeepney',
      operatorId: 'op-trece',
      path: trecePath,
      stops: ['p-market', 'p-kawayan', 'p-trece'],
      fare: [13, 32],
      hours: ['05:00', '20:00'],
      every: 12,
      verification: 'community',
    }),
    mkRoute({
      id: 'r-jeep-4',
      code: 'SM-J4',
      name: 'SM Dasmariñas – Carmona',
      kind: 'jeepney',
      operatorId: 'op-gma',
      path: carmonaPath,
      stops: ['p-sm', 'p-gma', 'p-carmona'],
      fare: [13, 34],
      hours: ['05:00', '21:00'],
      every: 10,
      verification: 'reported',
    }),
    mkRoute({
      id: 'r-uv-2',
      code: 'SL-UV2',
      name: 'Silang – Tagaytay',
      kind: 'uv',
      operatorId: 'op-tag',
      path: tagaytayUvPath,
      stops: ['p-silang', 'p-tagaytay'],
      fare: [45, 70],
      hours: ['05:00', '19:30'],
      every: 20,
      verification: 'official',
    }),
    mkRoute({
      id: 'r-uv-3',
      code: 'DB-UV3',
      name: 'Dasmariñas – Bacoor',
      kind: 'uv',
      operatorId: 'op-bacoor',
      path: bacoorPath,
      stops: ['p-market', 'p-anabu', 'p-imus', 'p-bacoor'],
      fare: [50, 85],
      hours: ['04:30', '21:00'],
      every: 15,
      verification: 'community',
    }),
    mkRoute({
      id: 'r-jeep-5',
      code: 'SAL-J5',
      name: 'Salawag – Dasmariñas',
      kind: 'jeepney',
      operatorId: 'op-coop',
      path: salawagJeepPath,
      stops: ['p-toda-hall', 'p-market'],
      fare: [13, 26],
      hours: ['05:00', '20:30'],
      every: 9,
      verification: 'community',
    }),
    mkRoute({
      id: 'r-bus-2',
      code: 'DT-B2',
      name: 'Dasmariñas – Tagaytay',
      kind: 'bus',
      operatorId: 'op-cavx',
      path: tagaytayBusPath,
      stops: ['p-market', 'p-sm', 'p-silang', 'p-tagaytay'],
      fare: [40, 95],
      hours: ['04:00', '20:00'],
      every: 25,
      verification: 'official',
    }),
    mkRoute({
      id: 'r-toda-2',
      code: 'IMU-T1',
      name: 'Imus Plaza TODA loop',
      kind: 'tricycle',
      operatorId: 'op-imus-toda',
      path: imusTodaPath,
      stops: ['p-imus', 'p-imus-cath', 'p-imus-mkt'],
      fare: [15, 30],
      hours: ['05:00', '22:00'],
      every: 5,
      verification: 'community',
      loop: true,
      turns: [
        { lng: 120.93606, lat: 14.42972, label: 'Turn right at the cathedral' },
        { lng: 120.94115, lat: 14.42304, label: 'Turn right at the public market' },
      ],
    }),
    mkRoute({
      id: 'r-toda-3',
      code: 'SIL-T1',
      name: 'Silang Crossing TODA loop',
      kind: 'tricycle',
      operatorId: 'op-silang-toda',
      path: silangTodaPath,
      stops: ['p-silang', 'p-silang-mkt', 'p-silangpob'],
      fare: [15, 30],
      hours: ['05:00', '21:00'],
      every: 6,
      verification: 'reported',
      loop: true,
      turns: [
        { lng: 120.97471, lat: 14.22331, label: 'Turn right at the municipal hall' },
        { lng: 120.97433, lat: 14.22406, label: 'Turn right at the church' },
      ],
    }),
  ]
}

const moreOperators: Operator[] = [
  {
    id: 'op-gentri',
    name: 'Gen. Trias–Dasma Jeepney Drivers Association',
    type: 'jeepney_coop',
    region: 'General Trias, Cavite',
    contact: 'Mang Pido',
    status: 'verified',
  },
  {
    id: 'op-trece',
    name: 'Trece Martires Transport Cooperative',
    type: 'jeepney_coop',
    region: 'Trece Martires, Cavite',
    contact: 'Aling Cora',
    status: 'verified',
  },
  { id: 'op-gma', name: 'GMA–Carmona Jeepney Operators', type: 'jeepney_coop', region: 'GMA, Cavite', contact: 'Mang Ben', status: 'verified' },
  { id: 'op-tag', name: 'Tagaytay UV Express Alliance', type: 'other', region: 'Tagaytay, Cavite', contact: 'Ms. Dela Peña', status: 'verified' },
  { id: 'op-bacoor', name: 'Bacoor UV Express Group', type: 'other', region: 'Bacoor, Cavite', contact: 'Mang Rudy', status: 'verified' },
  { id: 'op-cavx', name: 'Cavite Express Lines', type: 'bus_company', region: 'Cavite', contact: 'Mr. Santos', status: 'verified' },
  { id: 'op-imus-toda', name: 'Imus Plaza TODA', type: 'toda', region: 'Imus, Cavite', contact: 'Kap. Dolly', status: 'verified' },
  { id: 'op-silang-toda', name: 'Silang Crossing TODA', type: 'toda', region: 'Silang, Cavite', contact: 'Mang Tonyo', status: 'verified' },
  { id: 'op-pending2', name: 'Carmona Bus Liner', type: 'bus_company', region: 'Carmona, Cavite', contact: 'Ms. Villar', status: 'pending' },
]
export const seedOperators: Operator[] = [...baseOperators, ...moreOperators]

const NAMES = [
  'Ernesto Bautista',
  'Rodel Aquino',
  'Felix Navarro',
  'Danilo Garcia',
  'Ronnie Santos',
  'Allan Cruz',
  'Jun Reyes',
  'Noel Castro',
  'Benjie Flores',
  'Roberto Torres',
  'Edgar Rivera',
  'Manny Gonzales',
  'Rey Aguilar',
  'Dindo Soriano',
  'Pepito Domingo',
  'Jose Mercado',
  'Alvin Pineda',
  'Romeo Salazar',
  'Gerry Valdez',
  'Tonyo Mendoza',
  'Boyet Ocampo',
  'Efren Dizon',
  'Nestor Padilla',
  'Carlo Manalo',
  'Dennis Cabrera',
  'Rolly Evangelista',
  'Willy Francisco',
  'Ariel Ignacio',
  'Jhun Magno',
  'Totoy Lacson',
  'Berting Alcantara',
  'Mon Del Rosario',
  'Ador Sarmiento',
  'Lando Panganiban',
  'Ruel Bernardo',
  'Orly Hernandez',
  'Ding Villanueva',
  'Obet Marquez',
  'Carding Abad',
  'Tisoy Concepcion',
]

interface FleetSpec {
  op: string
  kind: VehicleKind
  route: string
  prefix: string
  plate: string
  plateBase: number
  from: number
  live: number
  idle?: number
  pending?: number
}

const FLEET: FleetSpec[] = [
  { op: 'op-coop', kind: 'jeepney', route: 'r-jeep-1', prefix: 'v-j', plate: 'DEM', plateBase: 1005, from: 5, live: 5, idle: 1 },
  { op: 'op-uv', kind: 'uv', route: 'r-uv-1', prefix: 'v-u', plate: 'DEM', plateBase: 2002, from: 2, live: 3, pending: 1 },
  { op: 'op-toda', kind: 'tricycle', route: 'r-toda-1', prefix: 'v-t', plate: 'TRI', plateBase: 3003, from: 3, live: 2, idle: 1 },
  { op: 'op-bus', kind: 'bus', route: 'r-bus-1', prefix: 'v-b', plate: 'BUS', plateBase: 4002, from: 2, live: 2 },
  { op: 'op-coop', kind: 'jeepney', route: 'r-jeep-5', prefix: 'v-sw', plate: 'DEM', plateBase: 1301, from: 1, live: 4, idle: 1 },
  { op: 'op-gentri', kind: 'jeepney', route: 'r-jeep-2', prefix: 'v-gt', plate: 'GTR', plateBase: 5001, from: 1, live: 5, pending: 1 },
  { op: 'op-trece', kind: 'jeepney', route: 'r-jeep-3', prefix: 'v-tm', plate: 'TMC', plateBase: 5101, from: 1, live: 4, idle: 1 },
  { op: 'op-gma', kind: 'jeepney', route: 'r-jeep-4', prefix: 'v-gm', plate: 'GMA', plateBase: 5201, from: 1, live: 4, pending: 1 },
  { op: 'op-tag', kind: 'uv', route: 'r-uv-2', prefix: 'v-tg', plate: 'TAG', plateBase: 6001, from: 1, live: 4, idle: 1 },
  { op: 'op-bacoor', kind: 'uv', route: 'r-uv-3', prefix: 'v-bc', plate: 'BCR', plateBase: 6101, from: 1, live: 4 },
  { op: 'op-cavx', kind: 'bus', route: 'r-bus-2', prefix: 'v-cx', plate: 'BUS', plateBase: 4101, from: 1, live: 4, pending: 1 },
  { op: 'op-imus-toda', kind: 'tricycle', route: 'r-toda-2', prefix: 'v-it', plate: 'TRI', plateBase: 3101, from: 1, live: 4, idle: 1 },
  { op: 'op-silang-toda', kind: 'tricycle', route: 'r-toda-3', prefix: 'v-st', plate: 'TRI', plateBase: 3201, from: 1, live: 3 },
]
const CAPACITY: Record<VehicleKind, number> = { jeepney: 22, uv: 14, bus: 50, tricycle: 3 }

const moreDrivers: Driver[] = []
const moreVehicles: Vehicle[] = []
let nameIdx = 0
for (const f of FLEET) {
  const total = f.live + (f.idle ?? 0) + (f.pending ?? 0)
  for (let i = 0; i < total; i++) {
    const n = f.from + i
    const id = `${f.prefix}${n}`
    const pending = i >= f.live + (f.idle ?? 0)
    let driverIds: string[] = []
    if (!pending) {
      const did = `drv-s${moreDrivers.length + 1}`
      moreDrivers.push({
        id: did,
        operatorId: f.op,
        name: NAMES[nameIdx++ % NAMES.length],
        phone: `0917 100 ${String(moreDrivers.length + 1).padStart(4, '0')}`,
        status: 'active',
      })
      driverIds = [did]
    }
    moreVehicles.push({
      id: id,
      operatorId: f.op,
      kind: f.kind,
      plate: `${f.plate} ${f.plateBase + i}`,
      capacity: CAPACITY[f.kind],
      routeId: f.route,
      driverIds,
      status: pending ? 'pending' : 'approved',
    })
    if (i < f.live) AUTO_TRIP_VEHICLES.push(id)
  }
}
// A few drivers waiting for an operator to approve them.
moreDrivers.push({ id: 'drv-r1', operatorId: 'op-gentri', name: 'Mario Peralta', phone: '0917 200 0001', status: 'requested' })
moreDrivers.push({ id: 'drv-r2', operatorId: 'op-gma', name: 'Paolo Sison', phone: '0917 200 0002', status: 'requested' })
moreDrivers.push({ id: 'drv-i1', operatorId: 'op-trece', name: '', phone: '', status: 'invited', inviteCode: 'TMC-2026' })

export const seedDrivers: Driver[] = [...baseDrivers, ...moreDrivers]
export const seedVehicles: Vehicle[] = [...baseVehicles, ...moreVehicles]

export function seedReports(now: number): Report[] {
  const min = 60000
  const r = (id: string, routeId: string, placeId: string, seat: Report['seat'], queue: Report['queue'], ago: number, reputation: number): Report => ({
    id,
    routeId,
    placeId,
    seat,
    queue,
    reputation,
    at: now - ago * min,
  })
  return [
    r('rp-1', 'r-jeep-1', 'p-market', 'empty', 'short', 2, 2),
    r('rp-2', 'r-jeep-1', 'p-market', 'filling', 'short', 6, 1),
    r('rp-3', 'r-jeep-1', 'p-sm', 'full', 'long', 4, 1),
    r('rp-4', 'r-uv-1', 'p-market', 'empty', 'none', 40, 1),
    r('rp-5', 'r-toda-1', 'p-toda-hall', 'empty', 'short', 3, 2),
    r('rp-6', 'r-bus-1', 'p-market', 'filling', 'long', 8, 3),
    r('rp-7', 'r-jeep-2', 'p-market', 'empty', 'short', 5, 2),
    r('rp-8', 'r-jeep-3', 'p-market', 'filling', 'short', 7, 1),
    r('rp-9', 'r-jeep-4', 'p-sm', 'full', 'long', 3, 2),
    r('rp-10', 'r-uv-2', 'p-silang', 'empty', 'none', 9, 2),
    r('rp-11', 'r-uv-3', 'p-imus', 'filling', 'short', 6, 1),
    r('rp-12', 'r-bus-2', 'p-silang', 'filling', 'short', 10, 3),
    r('rp-13', 'r-toda-2', 'p-imus', 'empty', 'none', 2, 2),
    r('rp-14', 'r-toda-3', 'p-silang', 'full', 'long', 4, 1),
  ]
}
