import { useState } from 'react'
import { Link, useNavigate, useSearchParams } from 'react-router-dom'
import * as api from '../../api'
import { useAsync } from '../../api/useAsync'
import { RatingBadge, likePct } from '../../components/Reviews'
import { Card, EmptyState, ErrorState, KIND_COLOR, KIND_GLYPH, Loading, kindLabel } from '../../components/ui'
import { useT } from '../../session'
import type { Review } from '../../types'

function ago(at: number, t: ReturnType<typeof useT>) {
  const d = Math.floor((Date.now() - at) / 86400000)
  return d < 1 ? t('today') : d === 1 ? t('yesterday') : t('daysAgo', { n: d })
}

const initials = (n: string) =>
  n
    .replace(/[^\p{L} ]/gu, '')
    .split(' ')
    .filter(Boolean)
    .slice(0, 2)
    .map((w) => w[0])
    .join('')
    .toUpperCase() || '?'

const AVATAR = ['#2b7de9', '#8a4fd3', '#d9792b', '#1f9d6b', '#c8456b', '#5b6bc0']
const avatarColor = (n: string) => AVATAR[[...n].reduce((h, c) => h + c.charCodeAt(0), 0) % AVATAR.length]

function LegReviews({ routeId, from, to }: { routeId: string; from: string; to: string }) {
  const t = useT()
  const route = useAsync(() => api.getRoute(routeId), [routeId])
  const reviews = useAsync(() => api.listReviews(routeId), [routeId])
  const places = useAsync(() => api.listPlaces(), [])
  const [vote, setVote] = useState<Review['vote']>('up')
  const [comment, setComment] = useState('')
  const [filter, setFilter] = useState<'all' | 'up' | 'down'>('all')
  const [writing, setWriting] = useState(false)
  const [busy, setBusy] = useState(false)
  const [failed, setFailed] = useState(false)
  const [posted, setPosted] = useState(false)
  if (route.error || reviews.error)
    return (
      <ErrorState
        onRetry={() => {
          route.reload()
          reviews.reload()
        }}
      />
    )
  if (!route.data || !reviews.data) return <Loading />
  const r = route.data
  const name = (id: string) => places.data?.find((p) => p.id === id)?.name ?? ''
  const stats = reviews.data.reduce((s, x) => ({ ...s, [x.vote]: s[x.vote] + 1 }), { up: 0, down: 0 })
  const total = stats.up + stats.down
  const pct = likePct(stats)
  const shown = reviews.data.filter((x) => filter === 'all' || x.vote === filter)
  const mine = reviews.data.find((x) => x.mine)

  async function submit() {
    setBusy(true)
    setFailed(false)
    try {
      await api.addReview({ routeId, vote, comment })
      setComment('')
      setWriting(false)
      setPosted(true)
    } catch {
      setFailed(true)
    } finally {
      setBusy(false)
    }
  }

  return (
    <div className="rv-layout">
      <div className="rv-side">
        <Card>
          <div className="rv-top">
            <div>
              <span className="t-code big" style={{ ['--kind' as string]: KIND_COLOR[r.kind] }}>
                {KIND_GLYPH[r.kind]} {r.code}
              </span>
              <h2 className="rv-name">{r.name}</h2>
              <div className="muted small">
                {kindLabel(r.kind, t)}
                {from && to && ` · ${name(from)} → ${name(to)}`}
              </div>
            </div>
            <div className={`rv-score ${pct === null ? '' : pct >= 70 ? 'good' : pct >= 45 ? 'mid' : 'bad'}`}>
              <b>{pct === null ? '–' : `${pct}%`}</b>
              <small>{t('liked')}</small>
            </div>
          </div>
          <div className="rv-bar" role="img" aria-label={t('ratingAria', stats)}>
            <i style={{ width: total ? `${(stats.up / total) * 100}%` : '0%' }} />
            <i style={{ width: total ? `${(stats.down / total) * 100}%` : '0%' }} />
          </div>
          <div className="row between">
            <RatingBadge stats={stats} compact />
            <span className="muted small">{total === 1 ? t('reviewOne') : t('reviewCount', { n: total })}</span>
          </div>
          <div className="rv-actions">
            <button
              className="btn primary"
              aria-expanded={writing}
              onClick={() => {
                // Editing starts from what the rider wrote before.
                if (!writing && mine) {
                  setVote(mine.vote)
                  setComment(mine.comment)
                }
                setPosted(false)
                setWriting((w) => !w)
              }}
            >
              ✍️ {mine ? t('editReview') : t('writeReview')}
            </button>
            <Link className="btn" to={`/ride/${r.id}?from=${from}&to=${to}`}>
              📍 {t('seeLive')}
            </Link>
          </div>
        </Card>

        <p className="ok" role="status" hidden={!posted}>
          {posted ? t('thanksReview') : ''}
        </p>

        {writing && (
          <Card className="rv-form">
            <h2>{t('rateRoute')}</h2>
            {mine && <p className="muted small">{t('yourReview')}</p>}
            <div className="vote-row" role="group" aria-label={t('rateRoute')}>
              <button className={`votebtn up${vote === 'up' ? ' on' : ''}`} aria-pressed={vote === 'up'} onClick={() => setVote('up')}>
                👍 {t('like')}
              </button>
              <button className={`votebtn down${vote === 'down' ? ' on' : ''}`} aria-pressed={vote === 'down'} onClick={() => setVote('down')}>
                👎 {t('dislike')}
              </button>
            </div>
            <textarea
              className="review-input"
              rows={3}
              maxLength={280}
              aria-label={t('commentHint')}
              placeholder={t('commentHint')}
              value={comment}
              onChange={(e) => setComment(e.target.value)}
            />
            {failed && (
              <p className="warn" role="alert">
                {t('reviewFailed')}
              </p>
            )}
            <div className="row between">
              <span className="muted small">{comment.length}/280</span>
              <button className="btn primary" disabled={busy} onClick={submit}>
                {t('postReview')}
              </button>
            </div>
          </Card>
        )}
      </div>

      <div className="rv-main">
        <div className="row wrap" role="group" aria-label={t('whatRidersSay', { n: total })}>
          {(['all', 'up', 'down'] as const).map((f) => (
            <button
              key={f}
              className={`chip btnchip${filter === f ? ' on' : ''}`}
              onClick={() => setFilter(f)}
              aria-pressed={filter === f}
              aria-label={f === 'all' ? `${t('filterAll')} ${total}` : `${f === 'up' ? t('like') : t('dislike')} ${f === 'up' ? stats.up : stats.down}`}
            >
              {f === 'all' ? `${t('filterAll')} ${total}` : f === 'up' ? `👍 ${stats.up}` : `👎 ${stats.down}`}
            </button>
          ))}
        </div>

        <ul className="review-list">
          {shown.map((x) => (
            <li key={x.id} className={`review ${x.vote}`}>
              <span className="avatar" style={{ background: avatarColor(x.author) }} aria-hidden="true">
                {x.mine ? '★' : initials(x.author)}
              </span>
              <div className="rv-body">
                <div className="rv-line">
                  <strong>{x.mine ? t('youName') : x.author}</strong>
                  <span className="muted small">{ago(x.at, t)}</span>
                  <span className="rv-vote" role="img" aria-label={x.vote === 'up' ? t('like') : t('dislike')}>
                    {x.vote === 'up' ? '👍' : '👎'}
                  </span>
                </div>
                <p>{x.comment || <span className="muted">{x.vote === 'up' ? t('likedNoComment') : t('dislikedNoComment')}</span>}</p>
              </div>
            </li>
          ))}
          {shown.length === 0 && <li className="muted">{total === 0 ? t('noReviewsYet') : t('noMatching')}</li>}
        </ul>
      </div>
    </div>
  )
}

/** Details of a ride option: each ride's rating and every rider's like or dislike and comment. */
export default function Reviews() {
  const t = useT()
  const nav = useNavigate()
  const [params] = useSearchParams()
  const legs = (params.get('legs') ?? '')
    .split(',')
    .filter(Boolean)
    .map((s) => {
      const [routeId, from = '', to = ''] = s.split(':')
      return { routeId, from, to }
    })
  const [tab, setTab] = useState(0)
  const codes = useAsync(() => Promise.all(legs.map((l) => api.getRoute(l.routeId))), [params.get('legs')])
  const leg = legs[Math.min(tab, legs.length - 1)]
  if (!leg || codes.error)
    return (
      <>
        <div className="page-head">
          <button className="iconbtn" onClick={() => nav(-1)} aria-label={t('back')}>
            ←
          </button>
          <h1>{t('reviewsTitle')}</h1>
        </div>
        <EmptyState>{t('reviewsUnavailable')}</EmptyState>
      </>
    )
  return (
    <div className="page-wide stack">
      <div className="page-head">
        <button className="iconbtn" onClick={() => nav(-1)} aria-label={t('back')}>
          ←
        </button>
        <h1>{t('reviewsTitle')}</h1>
      </div>
      {legs.length > 1 && (
        <div className="seg" role="tablist" aria-label={t('reviewsTitle')}>
          {legs.map((l, i) => {
            const r = codes.data?.[i]
            return (
              <button key={l.routeId} role="tab" aria-selected={tab === i} className={tab === i ? 'on' : ''} onClick={() => setTab(i)}>
                {r ? `${KIND_GLYPH[r.kind]} ${r.code}` : '…'}
              </button>
            )
          })}
        </div>
      )}
      {leg && <LegReviews key={leg.routeId} {...leg} />}
    </div>
  )
}
