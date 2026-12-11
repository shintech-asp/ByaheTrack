import { Link } from 'react-router-dom'
import * as api from '../../api'
import { useAsync } from '../../api/useAsync'
import { Card, EmptyState, ErrorState, KindBadge, Loading, PageHead, RouteStatusChip, VerificationChip } from '../../components/ui'
import { useT } from '../../session'
import { OperatorHeader, useOperator } from './useOperator'

export default function OperatorRoutes() {
  const t = useT()
  const { ops, operator } = useOperator()
  const routes = useAsync(() => (operator ? api.listOperatorRoutes(operator.id) : Promise.resolve([])), [operator?.id])

  if (ops.error) return <ErrorState onRetry={ops.reload} />
  if (!ops.data || !operator || !routes.data) return <Loading />

  return (
    <div className="console stack">
      <OperatorHeader operator={operator} operators={ops.data} />
      <PageHead
        title={t('routesTitle')}
        actions={
          <Link className="btn primary" to="/builder/new">
            {t('newRoute')}
          </Link>
        }
      />
      {routes.data.length === 0 && (
        <Card>
          <EmptyState>{t('noRoutes')}</EmptyState>
        </Card>
      )}
      <div className="route-grid">
        {routes.data.map((r) => (
          <Card key={r.id} className="route-card">
            <div className="row between wrap">
              <KindBadge kind={r.kind} />
              <RouteStatusChip status={r.status} />
            </div>
            <strong className="route-title">
              {r.code} · {r.name}
            </strong>
            <VerificationChip v={r.verification} />
          </Card>
        ))}
      </div>
    </div>
  )
}
