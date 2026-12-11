import type { Review } from '../types'

const NAMES = [
  'Maria S.',
  'Jun R.',
  'Aileen D.',
  'Kuya Mark',
  'Ate Joy',
  'Paolo C.',
  'Grace L.',
  'Rico M.',
  'Liza P.',
  'Ben A.',
  'Carla V.',
  'Noel T.',
  'Mika B.',
  'Dennis G.',
  'Tin H.',
  'Jerome F.',
  'Ana K.',
  'Rey O.',
  'Shane U.',
  'Migs E.',
]

const UP = [
  'Mabilis ang biyahe at maluwag pa.',
  'Laging may sakay kahit rush hour.',
  'Mabait ang driver, hindi nagpapasingit.',
  'Tama ang singil, walang dagdag.',
  'Malinis ang sasakyan and cool inside.',
  'Hindi natatagalan sa terminal, punuan agad.',
  'Safe ang biyahe, maayos magmaneho.',
  'Sakto sa schedule, every 10 minutes talaga.',
  'Sulit ang pamasahe para sa layo.',
  'Nagbibigay ng sukli nang tama. Salamat po!',
]

const DOWN = [
  'Sobrang haba ng pila tuwing umaga.',
  'Matagal bago mapuno, antay ng 20 minutes.',
  'Siksikan at mainit sa loob.',
  'Mabilis magpatakbo, nakakakaba.',
  'Minsan sinisingil ng mas mataas kaysa sa fare.',
  'Madalas traffic sa daan, late ako lagi.',
  'Bihira ang sasakyan pagkatapos ng 7pm.',
  'Hindi tumitigil sa tamang babaan.',
]

/** Small seeded random generator, so each route gets the same sample reviews on every load. */
function rng(seed: string) {
  let h = 2166136261
  for (let i = 0; i < seed.length; i++) h = Math.imul(h ^ seed.charCodeAt(i), 16777619)
  let a = h >>> 0
  return () => {
    a = (a + 0x6d2b79f5) >>> 0
    let t = a
    t = Math.imul(t ^ (t >>> 15), t | 1)
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61)
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296
  }
}

function shuffled<T>(arr: T[], rand: () => number): T[] {
  const a = [...arr]
  for (let i = a.length - 1; i > 0; i--) {
    const j = Math.floor(rand() * (i + 1))
    ;[a[i], a[j]] = [a[j], a[i]]
  }
  return a
}

/**
 * Sample reviews for each route. The mix of thumbs up and down differs per route
 * (some well liked, some mixed, a few poorly rated), and no comment or name repeats within a route.
 */
export function seedReviews(routeIds: string[], now: number): Review[] {
  const out: Review[] = []
  for (const id of routeIds) {
    const rand = rng(id)
    const count = 6 + Math.floor(rand() * 8)
    const likeRate = 0.15 + rand() * 0.8
    const ups = shuffled(UP, rand)
    const downs = shuffled(DOWN, rand)
    const names = shuffled(NAMES, rand)
    for (let i = 0; i < count; i++) {
      const vote: Review['vote'] = rand() < likeRate ? 'up' : 'down'
      const pool = vote === 'up' ? ups : downs
      out.push({
        id: `rv-${id}-${i}`,
        routeId: id,
        author: names[i % names.length],
        vote,
        comment: pool.pop() ?? (vote === 'up' ? UP[i % UP.length] : DOWN[i % DOWN.length]),
        at: now - Math.floor(rand() * 14 * 24 * 3600 * 1000) - 3600 * 1000,
      })
    }
  }
  return out.sort((a, b) => b.at - a.at)
}
