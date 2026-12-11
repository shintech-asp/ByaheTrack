import type { LngLat } from '../types'

const R = 6371000
const RAD = Math.PI / 180

export function haversine(a: LngLat, b: LngLat): number {
  const dLat = (b[1] - a[1]) * RAD
  const dLng = (b[0] - a[0]) * RAD
  const s = Math.sin(dLat / 2) ** 2 + Math.cos(a[1] * RAD) * Math.cos(b[1] * RAD) * Math.sin(dLng / 2) ** 2
  return 2 * R * Math.asin(Math.sqrt(s))
}

export function cumulative(path: LngLat[]): number[] {
  const out = [0]
  for (let i = 1; i < path.length; i++) out.push(out[i - 1] + haversine(path[i - 1], path[i]))
  return out
}

export function pathLength(path: LngLat[]): number {
  const c = cumulative(path)
  return c[c.length - 1] ?? 0
}

/** Point at a fraction (0..1) of the path length. */
export function pointAt(path: LngLat[], frac: number): LngLat {
  if (path.length === 0) return [0, 0]
  if (path.length === 1) return path[0]
  const cum = cumulative(path)
  const total = cum[cum.length - 1]
  const target = Math.min(1, Math.max(0, frac)) * total
  for (let i = 1; i < cum.length; i++) {
    if (target <= cum[i]) {
      const seg = cum[i] - cum[i - 1] || 1
      const t = (target - cum[i - 1]) / seg
      return [path[i - 1][0] + (path[i][0] - path[i - 1][0]) * t, path[i - 1][1] + (path[i][1] - path[i - 1][1]) * t]
    }
  }
  return path[path.length - 1]
}

/** Fraction (0..1) along the path of the point nearest to p. */
export function nearestFraction(path: LngLat[], p: LngLat): number {
  if (path.length < 2) return 0
  const cum = cumulative(path)
  const total = cum[cum.length - 1] || 1
  const k = Math.cos(p[1] * RAD)
  let best = Infinity
  let bestDist = 0
  for (let i = 0; i < path.length - 1; i++) {
    const ax = (path[i][0] - p[0]) * k
    const ay = path[i][1] - p[1]
    const bx = (path[i + 1][0] - p[0]) * k
    const by = path[i + 1][1] - p[1]
    const dx = bx - ax
    const dy = by - ay
    const len2 = dx * dx + dy * dy
    const t = len2 ? Math.min(1, Math.max(0, -(ax * dx + ay * dy) / len2)) : 0
    const cx = ax + t * dx
    const cy = ay + t * dy
    const d = cx * cx + cy * cy
    if (d < best) {
      best = d
      bestDist = cum[i] + t * (cum[i + 1] - cum[i])
    }
  }
  return bestDist / total
}

export function boundsOf(points: LngLat[]): [LngLat, LngLat] {
  let minLng = Infinity
  let minLat = Infinity
  let maxLng = -Infinity
  let maxLat = -Infinity
  for (const [lng, lat] of points) {
    minLng = Math.min(minLng, lng)
    maxLng = Math.max(maxLng, lng)
    minLat = Math.min(minLat, lat)
    maxLat = Math.max(maxLat, lat)
  }
  return [
    [minLng, minLat],
    [maxLng, maxLat],
  ]
}

export function uid(prefix: string): string {
  return `${prefix}-${Math.random().toString(36).slice(2, 8)}`
}

export function hashFrac(s: string): number {
  let h = 0
  for (let i = 0; i < s.length; i++) h = (h * 31 + s.charCodeAt(i)) >>> 0
  return (h % 90) / 100 + 0.05
}

/** The part of a path between two fractions (0..1 of its length), in either order. */
export function slicePath(path: LngLat[], f1: number, f2: number): LngLat[] {
  const lo = Math.min(f1, f2)
  const hi = Math.max(f1, f2)
  const cum = cumulative(path)
  const total = cum[cum.length - 1] || 1
  const out: LngLat[] = [pointAt(path, lo)]
  path.forEach((p, i) => {
    const f = cum[i] / total
    if (f > lo && f < hi) out.push(p)
  })
  out.push(pointAt(path, hi))
  return out
}

/** Share (0 to 1) of path a that lies within `within` metres of path b. Used to compare a proposed route with an existing one. */
export function overlapShare(a: LngLat[], b: LngLat[], within = 150): number {
  if (a.length < 2 || b.length < 2) return 0
  const n = 30
  let hit = 0
  for (let i = 0; i <= n; i++) {
    const p = pointAt(a, i / n)
    if (haversine(p, pointAt(b, nearestFraction(b, p))) <= within) hit++
  }
  return hit / (n + 1)
}
