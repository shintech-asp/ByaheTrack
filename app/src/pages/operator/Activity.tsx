import * as api from '../../api'
import { useAsync } from '../../api/useAsync'
import { Card, EmptyState, ErrorState, Loading, PageHead } from '../../components/ui'
import type { Key } from '../../i18n/dict'
import { useT } from '../../session'
import type { ActivityAction } from '../../types'
import { OperatorHeader, useOperator } from './useOperator'

const KEY: Record<ActivityAction, Key> = {
  driver_added: 'act_driver_added',
  driver_invited: 'act_driver_invited',
  driver_approved: 'act_driver_approved',
  driver_removed: 'act_driver_removed',
  driver_declined: 'act_driver_declined',
  vehicle_added: 'act_vehicle_added',
  vehicle_approved: 'act_vehicle_approved',
  vehicle_suspended: 'act_vehicle_suspended',
  vehicle_reinstated: 'act_vehicle_reinstated',
  route_submitted: 'act_route_submitted',
  staff_invited: 'act_staff_invited',
  staff_role: 'act_staff_role',
  staff_removed: 'act_staff_removed',
  import_drivers: 'act_import_drivers',
  import_vehicles: 'act_import_vehicles',
}

export default function Activity() {
  const t = useT()
  const { ops, operator } = useOperator()
  const log = useAsync(() => (operator ? api.listActivity(operator.id) : Promise.resolve([])), [operator?.id])
  if (ops.error) return <ErrorState onRetry={ops.reload} />
  if (!ops.data || !operator || !log.data) return <Loading />
  return (
    <div className="console stack">
      <OperatorHeader operator={operator} operators={ops.data} />
      <PageHead title={t('activityTitle')} sub={t('activitySub')} />
      <Card>
        {log.data.length === 0 && <EmptyState>{t('activityEmpty')}</EmptyState>}
        <ul className="plain list">
          {log.data.map((e) => (
            <li key={e.id}>
              <strong>{e.actor === 'me' ? t('actorYou') : e.actor}</strong> · {t(KEY[e.action])}{' '}
              <span className="audit-target">{e.action.startsWith('import_') ? `×${e.target}` : e.target}</span>
              <br />
              <small className="muted">{new Date(e.at).toLocaleString()}</small>
            </li>
          ))}
        </ul>
      </Card>
    </div>
  )
}
