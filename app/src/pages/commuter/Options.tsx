import { useState } from 'react'
import { Link, useNavigate, useSearchParams } from 'react-router-dom'
import * as api from '../../api'
import { useAsync } from '../../api/useAsync'
import { AvailabilityBadge, EmptyState, ErrorState, KIND_COLOR, KIND_GLYPH, Loading, VerificationChip, kindLabel } from '../../components/ui'
import { CommentTicker, RatingBadge, likePct } from '../../components/Reviews'
import { useT } from '../../session'
import type { VehicleKind } from '../../types'

export default function Options() {
  const t = useT()
  const nav = useNavigate()
  const [params] = useSearchParams()
  const from = params.get('from') ?? ''
  const to = params.get('to') ?? ''
  const [filter, setFilter] = useState<VehicleKind | 'all'>('all')
  const [sort, setSort] = useState<'fast' | 'rated'>('fast')
  const places = useAsync(() => api.listPlaces(), [])
  const options = useAsync(() => api.planTrips(from, to), [from, to])
  const routeIds = [...new Set((options.data ?? []).flatMap((o) => o.legs.map((l) => l.route.id)))]
  const idsKey = routeIds.join(',')
  const stats = useAsync(() => api.reviewStats(routeIds), [idsKey])
  const comments = useAsync(() => api.recentComments(routeIds, 200), [idsKey])

  if (options.error || places.error) return <ErrorState onRetry={options.reload} />
  if (!options.data || !places.data) return <Loading />

  const name = (id: string) => (id === 'me' ? t('myLocation') : (places.data!.find((p) => p.id === id)?.name ?? id))
  const kinds = [...new Set(options.data.flatMap((o) => o.legs.map((l) => l.route.kind)))]
  // Smoothed like-rate, so a route with 1 vote does not beat one with 30.
  const legScore = (id: string) => {
    const x = stats.data?.[id] ?? { up: 0, down: 0 }
    return (x.up + 3) / (x.up + x.down + 6)
  }
  // A trip is only as good as its weakest ride.
  const score = (o: (typeof options.data)[number]) => Math.min(...o.legs.map((l) => legScore(l.route.id)))
  const filtered = options.data.filter((o) => filter === 'all' || o.legs.some((l) => l.route.kind === filter))
  const shown = sort === 'rated' && stats.data ? [...filtered].sort((a, b) => score(b) - score(a) || a.minutes - b.minutes) : filtered
  const best = [...filtered].sort((a, b) => score(b) - score(a))[0]
  const topId = filtered.length > 1 && best && score(best) >= 0.6 ? best.legs.map((l) => l.route.id).join('+') : ''

  return (
    <div className="page-wide stack">
      <h1>{t('optionsTitle')}</h1>
      <p className="muted">
        {name(from)} → {name(to)}
      </p>

      {kinds.length > 1 && (
        <div className="row wrap" role="group" aria-label={t('vehicleType')}>
          <button className={`chip btnchip${filter === 'all' ? ' on' : ''}`} onClick={() => setFilter('all')}>
            {t('filterAll')}
          </button>
          {kinds.map((k) => (
            <button key={k} className={`chip btnchip${filter === k ? ' on' : ''}`} onClick={() => setFilter(k)}>
              {KIND_GLYPH[k]} {kindLabel(k, t)}
            </button>
          ))}
        </div>
      )}

      {options.data.length > 1 && (
        <div className="sortbar" role="group" aria-label={t('sortBy')}>
          <button className={sort === 'fast' ? 'on' : ''} aria-pressed={sort === 'fast'} onClick={() => setSort('fast')}>
            ⏱ {t('sortFast')}
          </button>
          <button className={sort === 'rated' ? 'on' : ''} aria-pressed={sort === 'rated'} onClick={() => setSort('rated')}>
            ⭐ {t('sortRated')}
          </button>
        </div>
      )}

      {shown.length === 0 && (
        <EmptyState>
          {t('noOptions')} <Link to="/builder/new">{t('addRoute')}</Link>
        </EmptyState>
      )}

      <div className="opt-list">
        {shown.map((o, idx) => {
          const ids = o.legs.map((l) => l.route.id)
          const legsParam = o.legs.map((l) => `${l.route.id}:${l.fromPlaceId}:${l.toPlaceId}`).join(',')
          const items = (comments.data ?? [])
            .filter((c) => ids.includes(c.routeId))
            .slice(0, 6)
            .map((c) => (c.mine ? { ...c, author: t('youName') } : c))
          const key = `${ids.join('+')}|${legsParam}`
          const weakest = o.legs.reduce((w, l) => ((likePct(stats.data?.[l.route.id]) ?? 101) < (likePct(stats.data?.[w.route.id]) ?? 101) ? l : w))
          const weakPct = likePct(stats.data?.[weakest.route.id])
          return (
            <Link
              key={key}
              className="card option opt"
              to={`/reviews?legs=${legsParam}`}
              aria-label={`${o.legs.map((l) => l.route.code).join(' → ')}, ₱${o.fare}. ${t('seeReviews')}`}
            >
              <div className="opt-head">
                <div className="opt-route">
                  {o.legs.map((l, i) => (
                    <span key={l.route.id} className="opt-route">
                      {i > 0 && <span className="arrow">›</span>}
                      <span
                        className="t-code big"
                        style={{
                          ['--kind' as string]: KIND_COLOR[l.route.kind],
                        }}
                      >
                        {KIND_GLYPH[l.route.kind]} {l.route.code}
                      </span>
                    </span>
                  ))}
                </div>
                <div className="opt-price">
                  <b>₱{o.fare}</b>
                  <small>{t('minutesShort', { n: o.minutes })}</small>
                </div>
              </div>
              {o.legs.length === 1 && <div className="muted small">{o.route.name}</div>}
              <div className="opt-meta">
                {topId === ids.join('+') && <span className="badge-top">⭐ {t('topRated')}</span>}
                {o.legs.length === 1 ? (
                  <RatingBadge stats={stats.data?.[o.route.id]} />
                ) : (
                  weakPct !== null && (
                    <span className="chip">
                      {t('weakestRide', {
                        code: weakest.route.code,
                        pct: weakPct,
                      })}
                    </span>
                  )
                )}
                {o.transfers > 0 && <span className="chip">{o.transfers === 1 ? t('transferOne') : t('transfers', { n: o.transfers })}</span>}
                {o.legs.length === 1 && <AvailabilityBadge level={o.availability.level} />}
                {o.legs.length === 1 && <VerificationChip v={o.route.verification} />}
              </div>
              {o.legs.length > 1 && (
                <ol className="timeline">
                  {o.legs.map((l, i) => (
                    <li key={l.route.id} className="tl-leg" style={{ ['--kind' as string]: KIND_COLOR[l.route.kind] }}>
                      <span className="tl-dot" aria-hidden="true">
                        {i + 1}
                      </span>
                      <div className="tl-body">
                        <b>{l.route.code}</b> <small>· ₱{l.fare}</small>
                        <span className="tl-place">
                          {name(l.fromPlaceId)} → {name(l.toPlaceId)}
                        </span>
                      </div>
                      <div className="tl-rate">
                        <RatingBadge stats={stats.data?.[l.route.id]} compact />
                      </div>
                    </li>
                  ))}
                </ol>
              )}
              {comments.data && stats.data && (
                <CommentTicker
                  items={items}
                  offset={idx}
                  emptyText={ids.some((id) => (stats.data?.[id]?.up ?? 0) + (stats.data?.[id]?.down ?? 0) > 0) ? t('noCommentsYet') : t('noReviewsYet')}
                />
              )}
              <div className="opt-foot">
                <span>{t('seeReviews')}</span>
                <span aria-hidden="true">›</span>
              </div>
            </Link>
          )
        })}
      </div>
      <button className="link" onClick={() => nav(-1)}>
        ← {t('back')}
      </button>
    </div>
  )
}
