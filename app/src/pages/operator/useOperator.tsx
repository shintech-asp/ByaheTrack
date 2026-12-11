import { Link } from 'react-router-dom'
import * as api from '../../api'
import { useAsync } from '../../api/useAsync'
import { Card } from '../../components/ui'
import { useSession, useT } from '../../session'
import type { Operator } from '../../types'

export function useOperator() {
  const { session } = useSession()
  const ops = useAsync(() => api.listOperators(), [])
  const operator = ops.data?.find((o) => o.id === session.operatorId) ?? ops.data?.[0]
  return { ops, operator }
}

/** Organization switcher (demo) and the verification banner shown on every operator screen. */
export function OperatorHeader({ operator, operators }: { operator: Operator; operators: Operator[] }) {
  const t = useT()
  const { update } = useSession()
  return (
    <>
      <div className="opbar">
        <label className="opbar-pick">
          <span>{t('orgLabel')}</span>
          <select value={operator.id} onChange={(e) => update({ operatorId: e.target.value })}>
            {operators.map((o) => (
              <option key={o.id} value={o.id}>
                {o.name}
              </option>
            ))}
          </select>
        </label>
        <Link className="opbar-link" to="/operator/signup">
          + {t('registerNew')}
        </Link>
      </div>
      {operator.status === 'pending' && (
        <Card className="banner warn-card">
          <strong>{t('pendingTitle')}</strong>
          <p>{t('pendingBody')}</p>
          <button className="btn" onClick={() => api.simulateVerification(operator.id)}>
            {t('simulateVerify')}
          </button>
        </Card>
      )}
    </>
  )
}
