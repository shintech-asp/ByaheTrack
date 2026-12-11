import { Link } from 'react-router-dom'
import * as api from '../../api'
import { useAsync } from '../../api/useAsync'
import Reputation from '../../components/Reputation'
import { Card, EmptyState, ErrorState, KindBadge, Loading, PageHead, RouteStatusChip, VerificationChip } from '../../components/ui'
import { useT } from '../../session'

export default function BuilderHome() {
  const t = useT()
  const mine = useAsync(() => api.listMyRoutes(), [])
  if (mine.error) return <ErrorState onRetry={mine.reload} />
  if (!mine.data) return <Loading />
  return (
    <div className="console stack">
      <PageHead
        title={t('myContributions')}
        actions={
          <Link className="btn primary" to="/builder/new">
            {t('newRoute')}
          </Link>
        }
      />
      <Reputation />
      <h2>{t('myRoutesHead')}</h2>
      {mine.data.length === 0 && (
        <Card>
          <EmptyState>{t('noRoutes')}</EmptyState>
        </Card>
      )}
      <div className="route-grid">
        {mine.data.map((r) => (
          <Card key={r.id} className="route-card">
            <div className="row between wrap">
              <KindBadge kind={r.kind} />
              <RouteStatusChip status={r.status} />
            </div>
            <strong className="route-title">{r.name}</strong>
            {r.modNote && <small className="warn">{t('modNoteLabel', { note: r.modNote })}</small>}
            <VerificationChip v={r.verification} />
            {r.status === 'needs_info' && (
              <button className="btn small primary" onClick={() => api.resubmitRoute(r.id)}>
                {t('routeResubmit')}
              </button>
            )}
          </Card>
        ))}
      </div>
    </div>
  )
}
