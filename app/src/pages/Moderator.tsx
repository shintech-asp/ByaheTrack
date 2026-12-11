import { useEffect, useMemo, useState } from 'react'
import * as api from '../api'
import { useAsync } from '../api/useAsync'
import Icon, { type IconName } from '../components/Icon'
import MapView, { type MapLine } from '../components/MapView'
import RegionsPanel from '../components/RegionsPanel'
import { Card, EmptyState, ErrorState, KIND_COLOR, KIND_GLYPH, KindBadge, Loading, PageHead, RouteStatusChip, kindLabel } from '../components/ui'
import type { Key } from '../i18n/dict'
import { overlapShare, pathLength } from '../lib/geo'
import { useSession, useT } from '../session'
import type { AuditAction, Review, Route, VehicleKind } from '../types'

type Tab = 'queue' | 'coverage' | 'regions' | 'reviews' | 'flags' | 'audit'

const AUDIT_KEY: Record<AuditAction, Key> = {
  route_approved: 'audit_route_approved',
  route_rejected: 'audit_route_rejected',
  route_info: 'audit_route_info',
  org_verified: 'audit_org_verified',
  org_suspended: 'audit_org_suspended',
  review_removed: 'audit_review_removed',
  flag_dismissed: 'audit_flag_dismissed',
  region_added: 'audit_region_added',
  region_removed: 'audit_region_removed',
  mod_assigned: 'audit_mod_assigned',
  mod_unassigned: 'audit_mod_unassigned',
}

/** The published route of the same vehicle type that the proposed path follows most closely. */
function closestExisting(route: Route, published: Route[]) {
  let best: { route: Route; share: number } | undefined
  for (const p of published) {
    if (p.kind !== route.kind) continue
    const share = overlapShare(route.path, p.path)
    if (!best || share > best.share) best = { route: p, share }
  }
  return best && best.share >= 0.15 ? best : undefined
}

function RouteReviewCard({
  route,
  published,
  busy,
  onDecide,
}: {
  route: Route
  published: Route[]
  busy: boolean
  onDecide: (d: 'approve' | 'reject' | 'info', note?: string) => void
}) {
  const t = useT()
  const [note, setNote] = useState(route.modNote ?? '')
  const match = useMemo(() => closestExisting(route, published), [route, published])
  const lines: MapLine[] = [
    ...(match ? [{ id: `ex-${route.id}`, coords: match.route.path, color: '#6b7a72', dashed: true, width: 4, opacity: 0.8 }] : []),
    { id: `new-${route.id}`, coords: route.path, color: KIND_COLOR[route.kind], width: 5 },
  ]
  const fit = [...route.path, ...(match ? match.route.path : [])]
  return (
    <Card className="route-card">
      <div className="row between wrap">
        <KindBadge kind={route.kind} />
        <RouteStatusChip status={route.status} />
      </div>
      <strong className="route-title">{route.name}</strong>
      <span className="muted">
        {t('modPathInfo', { km: (pathLength(route.path) / 1000).toFixed(1), n: route.stops.length, fare: `₱${route.minFare}–${route.maxFare}` })}
      </span>
      <MapView label={route.name} lines={lines} fit={fit} fitKey={`mod-${route.id}`} height="210px" />
      <small className="muted">{match ? t('modOverlap', { pct: Math.round(match.share * 100), code: match.route.code }) : t('modNewCoverage')}</small>
      <span className="legend">
        <span className="swatch" style={{ background: KIND_COLOR[route.kind] }} aria-hidden="true" /> {t('modProposed')}
        {match && (
          <>
            <span className="swatch dashed" aria-hidden="true" /> {t('modExisting', { code: match.route.code })}
          </>
        )}
      </span>
      {route.status === 'needs_info' && <small className="warn">{t('modWaiting')}</small>}
      <label className="field fullw">
        <span>{t('modInfoLabel')}</span>
        <input value={note} maxLength={280} onChange={(e) => setNote(e.target.value)} />
      </label>
      <div className="act-row">
        <button className="btn primary" disabled={busy} aria-label={`${t('approve')} ${route.name}`} onClick={() => onDecide('approve')}>
          {t('approve')}
        </button>
        <button
          className="btn"
          disabled={busy || !note.trim() || (route.status === 'needs_info' && note.trim() === route.modNote)}
          aria-label={`${t('modRequestInfo')} ${route.name}`}
          onClick={() => onDecide('info', note)}
        >
          {t('modRequestInfo')}
        </button>
        <button className="btn danger" disabled={busy} aria-label={`${t('reject')} ${route.name}`} onClick={() => onDecide('reject', note)}>
          {t('reject')}
        </button>
      </div>
    </Card>
  )
}

function Coverage() {
  const t = useT()
  const cov = useAsync(() => api.getCoverage(), [])
  if (cov.error) return <ErrorState onRetry={cov.reload} />
  if (!cov.data) return <Loading />
  const c = cov.data
  const kinds = Object.keys(c.byKind) as VehicleKind[]
  const max = Math.max(1, ...kinds.map((k) => c.byKind[k]))
  const tiles = [
    { label: t('covRoutes'), value: String(c.published) },
    { label: t('covVerified'), value: `${c.verifiedPct}%` },
    { label: t('covStops'), value: String(c.stops) },
    { label: t('covLive'), value: `${c.liveVehicles}/${c.totalVehicles}` },
  ]
  return (
    <>
      <div className="stats">
        {tiles.map((x) => (
          <Card key={x.label} className="stat">
            <strong>{x.value}</strong>
            <span>{x.label}</span>
          </Card>
        ))}
      </div>
      <div className="split cov-split">
        <Card>
          <h2>{t('covByKind')}</h2>
          <ul className="plain bars">
            {kinds.map((k) => (
              <li key={k}>
                <span className="bar-label">
                  {KIND_GLYPH[k]} {kindLabel(k, t)}
                </span>
                <span className="bar-track" aria-hidden="true">
                  <span className="bar-fill" style={{ width: `${(c.byKind[k] / max) * 100}%`, background: KIND_COLOR[k] }} />
                </span>
                <strong>{c.byKind[k]}</strong>
              </li>
            ))}
          </ul>
        </Card>
        <Card>
          <h2>{t('covQuality')}</h2>
          <ul className="plain list">
            <li>
              <div className="row between">
                <span>{t('covUnverified')}</span>
                <strong>{c.onlyReported.length}</strong>
              </div>
              {c.onlyReported.length > 0 && <small className="muted audit-time">{c.onlyReported.map((r) => r.code).join(' · ')}</small>}
            </li>
            <li className="row between">
              <span>{t('covNoReviews')}</span>
              <strong>{c.noReviews}</strong>
            </li>
            <li className="row between">
              <span>{t('covNoTurns')}</span>
              <strong>{c.noTurns}</strong>
            </li>
          </ul>
          {c.onlyReported.length === 0 ? <p className="ok">{t('covAllGood')}</p> : <p className="muted">{c.onlyReported.map((r) => r.code).join(' · ')}</p>}
        </Card>
      </div>
    </>
  )
}

function AuditLog({ lang }: { lang: string }) {
  const t = useT()
  const log = useAsync(() => api.listAudit(), [])
  if (log.error) return <ErrorState onRetry={log.reload} />
  if (!log.data) return <Loading />
  return (
    <Card>
      {log.data.length === 0 && <EmptyState>{t('auditEmpty')}</EmptyState>}
      {log.data.length > 0 && (
        <ul className="plain list">
          {log.data.map((e) => (
            <li key={e.id}>
              <strong>
                {t(AUDIT_KEY[e.action])} <span className="audit-target">{e.target}</span>
              </strong>
              {e.note && <div className="muted">“{e.note}”</div>}
              <small className="muted audit-time">{new Date(e.at).toLocaleString(lang === 'fil' ? 'fil-PH' : 'en-PH')}</small>
            </li>
          ))}
        </ul>
      )}
    </Card>
  )
}

export default function Moderator() {
  const t = useT()
  const [tab, setTab] = useState<Tab>('queue')
  const [regionId, setRegionId] = useState('')
  const regionOpts = useAsync(() => api.listRegionOptions(), [])
  const scoped = tab === 'queue' || tab === 'flags' ? regionId : ''
  const queue = useAsync(() => api.getModerationQueue(scoped || undefined), [scoped])
  useEffect(() => {
    if (regionId && regionOpts.data && !regionOpts.data.some((r) => r.id === regionId)) setRegionId('')
  }, [regionOpts.data, regionId])
  const routes = useAsync(() => api.listRoutes(), [])
  const [routeId, setRouteId] = useState('')
  const [busy, setBusy] = useState(false)
  const [failed, setFailed] = useState(false)
  const { session } = useSession()
  const rid = routeId || routes.data?.[0]?.id || ''
  const reviews = useAsync(() => (rid ? api.listReviews(rid) : Promise.resolve([] as Review[])), [rid])

  const stats: { label: string; value: number; icon: IconName; tab: Tab }[] = useMemo(
    () => [
      { label: t('modStatRoutes'), value: queue.data?.routes.length ?? 0, icon: 'route', tab: 'queue' },
      { label: t('modStatOrgs'), value: queue.data?.operators.length ?? 0, icon: 'users', tab: 'queue' },
      { label: t('modStatFlags'), value: queue.data?.flags.length ?? 0, icon: 'flag', tab: 'flags' },
    ],
    [queue.data, t],
  )

  if (queue.error) return <ErrorState onRetry={queue.reload} />
  if (!queue.data || !routes.data) return <Loading />
  const q = queue.data
  const regionName = scoped ? regionOpts.data?.find((r) => r.id === scoped)?.name : undefined
  const published = routes.data
  const act = async (fn: () => Promise<void>) => {
    if (busy) return
    setBusy(true)
    setFailed(false)
    try {
      await fn()
    } catch {
      setFailed(true)
    } finally {
      setBusy(false)
    }
  }
  const flagTarget = (f: (typeof q.flags)[number]) => {
    if (f.targetType === 'route') {
      const r = published.find((x) => x.id === f.targetId)
      return `${t('flagRoute')} · ${r ? `${r.code} ${r.name}` : f.targetId}`
    }
    return `${t('flagVehicle')} · ${f.targetId}`
  }
  const tabs: { id: Tab; label: string }[] = [
    { id: 'queue', label: t('modQueueTab') },
    { id: 'coverage', label: t('modCoverageTab') },
    { id: 'regions', label: t('modRegionsTab') },
    { id: 'reviews', label: t('modReviewsTab') },
    { id: 'flags', label: t('modFlagsTab') },
    { id: 'audit', label: t('modAuditTab') },
  ]

  return (
    <div className="console stack">
      <PageHead title={t('moderatorTitle')} sub={t('modSub')} />
      <div className="stats stats-3">
        {stats.map((s) => (
          <button key={s.label} type="button" className="card stat statlink" onClick={() => setTab(s.tab)}>
            <span className="stat-icon" aria-hidden="true">
              <Icon name={s.icon} size={20} />
            </span>
            <strong>{s.value}</strong>
            <span>{s.label}</span>
          </button>
        ))}
      </div>

      {failed && (
        <p className="warn" role="alert">
          {t('modActionFailed')}
        </p>
      )}
      <div className="seg" role="group" aria-label={t('moderatorTitle')}>
        {tabs.map((x) => (
          <button key={x.id} type="button" className={tab === x.id ? 'on' : ''} aria-pressed={tab === x.id} onClick={() => setTab(x.id)}>
            {x.label}
          </button>
        ))}
      </div>
      {(tab === 'queue' || tab === 'flags') && regionOpts.data && (
        <label className="field region-filter">
          <span>{t('regionFilter')}</span>
          <select value={regionId} onChange={(e) => setRegionId(e.target.value)}>
            <option value="">{t('regionAll')}</option>
            {regionOpts.data.map((r) => (
              <option key={r.id} value={r.id}>
                {r.name}
              </option>
            ))}
          </select>
        </label>
      )}

      {tab === 'queue' && (
        <>
          <h2>{t('modRoutesHead')}</h2>
          {q.routes.length === 0 && (
            <Card>
              <EmptyState>{regionName ? t('modNothingRegion', { region: regionName }) : t('modNothing')}</EmptyState>
            </Card>
          )}
          <div className="route-grid">
            {q.routes.map((r) => (
              <RouteReviewCard key={r.id} route={r} published={published} busy={busy} onDecide={(d, note) => act(() => api.decideRoute(r.id, d, note))} />
            ))}
          </div>

          <h2 id="mod-orgs">{t('modOrgsHead')}</h2>
          {q.operators.length === 0 && (
            <Card>
              <EmptyState>{regionName ? t('modNothingRegion', { region: regionName }) : t('modNothing')}</EmptyState>
            </Card>
          )}
          <div className="route-grid">
            {q.operators.map((o) => (
              <Card key={o.id} className="route-card">
                <strong className="route-title">{o.name}</strong>
                <span className="muted">
                  {o.region} · {o.contact}
                </span>
                <div className="row">
                  <button
                    className="btn primary"
                    disabled={busy}
                    aria-label={`${t('modVerify')} ${o.name}`}
                    onClick={() => act(() => api.decideOperator(o.id, 'verify'))}
                  >
                    {t('modVerify')}
                  </button>
                  <button
                    className="btn"
                    disabled={busy}
                    aria-label={`${t('modSuspend')} ${o.name}`}
                    onClick={() => act(() => api.decideOperator(o.id, 'suspend'))}
                  >
                    {t('modSuspend')}
                  </button>
                </div>
              </Card>
            ))}
          </div>
        </>
      )}

      {tab === 'coverage' && <Coverage />}
      {tab === 'regions' && <RegionsPanel />}

      {tab === 'reviews' && (
        <Card>
          <label className="field">
            <span>{t('modPickRoute')}</span>
            <select value={rid} onChange={(e) => setRouteId(e.target.value)}>
              {published.map((r) => (
                <option key={r.id} value={r.id}>
                  {r.code} · {r.name}
                </option>
              ))}
            </select>
          </label>
          <p className="muted">{t('modReviewsHint')}</p>
          {reviews.data && reviews.data.length === 0 && <EmptyState>{t('modNoReviews')}</EmptyState>}
          <ul className="plain list">
            {(reviews.data ?? []).map((r) => (
              <li key={r.id} className="row between wrap">
                <span>
                  <strong>
                    <span aria-hidden="true">{r.vote === 'up' ? '👍' : '👎'}</span>{' '}
                    <span className="sr-only">{r.vote === 'up' ? t('like') : t('dislike')}</span> {r.author}
                  </strong>
                  <br />
                  <small className="muted">{r.comment || '—'}</small>
                </span>
                <button
                  className="btn small danger"
                  disabled={busy}
                  onClick={() =>
                    act(async () => {
                      await api.removeReview(r.id)
                    })
                  }
                >
                  {t('modRemoveReview')}
                </button>
              </li>
            ))}
          </ul>
        </Card>
      )}

      {tab === 'flags' && (
        <Card>
          {q.flags.length === 0 && <EmptyState>{t('modNoFlags')}</EmptyState>}
          <ul className="plain list">
            {q.flags.map((f) => (
              <li key={f.id} className="row between wrap">
                <span>
                  <strong>{f.reason}</strong>
                  <br />
                  <small className="muted">
                    {flagTarget(f)} {f.details && `· ${f.details}`}
                  </small>
                </span>
                <button className="btn small" disabled={busy} onClick={() => act(() => api.dismissFlag(f.id))}>
                  {t('modDismiss')}
                </button>
              </li>
            ))}
          </ul>
        </Card>
      )}

      {tab === 'audit' && <AuditLog lang={session.lang} />}
    </div>
  )
}
