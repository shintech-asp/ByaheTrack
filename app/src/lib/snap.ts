import type { LngLat } from '../types'

const TOKEN = (import.meta.env.VITE_MAPBOX_TOKEN as string | undefined) ?? ''

/**
 * Snaps a straight segment to the road network with the Mapbox Directions API,
 * returning the road geometry between a and b. Throws if the request fails or no road is found.
 * Uses the driving profile, which follows one-way streets like a jeepney, bus or tricycle would.
 */
export async function snapSegment(a: LngLat, b: LngLat, signal?: AbortSignal): Promise<LngLat[]> {
  if (!TOKEN) throw new Error('no-token')
  const url =
    `https://api.mapbox.com/directions/v5/mapbox/driving/${a[0]},${a[1]};${b[0]},${b[1]}` +
    `?geometries=geojson&overview=full&access_token=${encodeURIComponent(TOKEN)}`
  const res = await fetch(url, { signal })
  if (!res.ok) throw new Error(`snap-${res.status}`)
  const data = (await res.json()) as { routes?: { geometry: { coordinates: LngLat[] } }[] }
  const coords = data.routes?.[0]?.geometry.coordinates
  if (!coords || coords.length < 2) throw new Error('no-road')
  return coords
}
