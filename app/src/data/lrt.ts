import type { LngLat } from '../types'

// Sample, approximate station positions for the prototype. Not surveyed.
export const lrtStations: { id: string; name: string; lng: number; lat: number }[] = [
  { id: 's1', name: 'Baclaran', lng: 120.9985, lat: 14.5343 },
  { id: 's2', name: 'EDSA', lng: 120.9986, lat: 14.5389 },
  { id: 's3', name: 'Libertad', lng: 120.9986, lat: 14.5476 },
  { id: 's4', name: 'Gil Puyat', lng: 120.997, lat: 14.5543 },
  { id: 's5', name: 'Vito Cruz', lng: 120.9946, lat: 14.5632 },
  { id: 's6', name: 'Quirino', lng: 120.9917, lat: 14.5702 },
  { id: 's7', name: 'Pedro Gil', lng: 120.9886, lat: 14.5766 },
]

export const lrtPath: LngLat[] = lrtStations.map((s) => [s.lng, s.lat])
