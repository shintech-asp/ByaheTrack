import { useEffect, useState } from 'react'
import type { ReviewStats } from '../api'
import { useT } from '../session'
import type { Review } from '../types'
import { KIND_COLOR } from './ui'
import type { VehicleKind } from '../types'

/** Share of riders who liked, or null with no votes. */
export const likePct = (s?: ReviewStats) => (s && s.up + s.down > 0 ? Math.round((s.up / (s.up + s.down)) * 100) : null)

/** Thumbs-up and thumbs-down counts, and the share of riders who liked it. */
export function RatingBadge({ stats, big, compact }: { stats?: ReviewStats; big?: boolean; compact?: boolean }) {
  const t = useT()
  const up = stats?.up ?? 0
  const down = stats?.down ?? 0
  const pct = likePct(stats)
  return (
    <span className={`rating${big ? ' big' : ''}`} role="img" aria-label={t('ratingAria', { up, down })}>
      <span className="r-up">👍 {up}</span>
      <span className="r-down">👎 {down}</span>
      {pct !== null && !compact && <span className={`r-pct ${pct >= 70 ? 'good' : pct >= 45 ? 'mid' : 'bad'}`}>{pct}%</span>}
    </span>
  )
}

export type TickerItem = Pick<Review, 'id' | 'author' | 'vote' | 'comment'> & { code?: string; kind?: VehicleKind }

/** Shows one comment at a time, sliding to the next every few seconds, with a thumbs up or down beside it. */
export function CommentTicker({ items, offset = 0, emptyText }: { items: TickerItem[]; offset?: number; emptyText?: string }) {
  const [i, setI] = useState(offset)
  useEffect(() => {
    // People who asked their device for less motion get one fixed comment, not an auto-advancing one.
    if (items.length < 2 || window.matchMedia?.('(prefers-reduced-motion: reduce)').matches) return
    const id = setInterval(() => setI((n) => n + 1), 3600)
    return () => clearInterval(id)
  }, [items.length])
  if (items.length === 0) return emptyText ? <p className="ticker-empty muted small">{emptyText}</p> : null
  const at = i % items.length
  const c = items[at]
  return (
    <div className="ticker" aria-hidden="true">
      <div key={c.id} className={`ticker-item ${c.vote}`}>
        <span className="t-thumb" aria-hidden="true">
          {c.vote === 'up' ? '👍' : '👎'}
        </span>
        <div>
          <div className="t-text">“{c.comment}”</div>
          <div className="t-by">
            {c.code && (
              <span className="t-code" style={{ ['--kind' as string]: c.kind ? KIND_COLOR[c.kind] : undefined }}>
                {c.code}
              </span>
            )}
            <span>{c.author}</span>
          </div>
        </div>
      </div>
      {items.length > 1 && (
        <div className="ticker-dots">
          {items.slice(0, 6).map((x, k) => (
            <i key={x.id} className={k === at % Math.min(6, items.length) ? 'on' : ''} />
          ))}
        </div>
      )}
    </div>
  )
}
