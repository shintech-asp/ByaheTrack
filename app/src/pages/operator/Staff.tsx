import { useState, type FormEvent } from 'react'
import * as api from '../../api'
import { useAsync } from '../../api/useAsync'
import { Card, ErrorState, Loading, PageHead } from '../../components/ui'
import type { Key } from '../../i18n/dict'
import { useT } from '../../session'
import type { StaffRole } from '../../types'
import { OperatorHeader, useOperator } from './useOperator'

const ROLE_KEY: Record<StaffRole, Key> = { owner: 'roleOwner', admin: 'roleAdmin', dispatcher: 'roleDispatcher' }
const PERM_KEY: Record<StaffRole, Key> = { owner: 'permOwner', admin: 'permAdmin', dispatcher: 'permDispatcher' }

export default function Staff() {
  const t = useT()
  const { ops, operator } = useOperator()
  const staff = useAsync(() => (operator ? api.listStaff(operator.id) : Promise.resolve([])), [operator?.id])
  const [name, setName] = useState('')
  const [email, setEmail] = useState('')
  const [role, setRole] = useState<StaffRole>('dispatcher')
  const [confirmId, setConfirmId] = useState<string | null>(null)

  if (ops.error) return <ErrorState onRetry={ops.reload} />
  if (!ops.data || !operator || !staff.data) return <Loading />
  const locked = operator.status !== 'verified'

  async function invite(e: FormEvent) {
    e.preventDefault()
    await api.inviteStaff(operator!.id, name, email, role)
    setName('')
    setEmail('')
  }

  return (
    <div className="console stack">
      <OperatorHeader operator={operator} operators={ops.data} />
      <PageHead title={t('staffTitle')} sub={t('staffSub')} />
      <div className="split">
        <div className="split-main stack">
          <Card className="tablecard">
            <ul className="plain list team-list">
              {staff.data.map((m) => (
                <li key={m.id} className="team-row">
                  <span className="avatar" aria-hidden="true">
                    {m.name.slice(0, 1)}
                  </span>
                  <span className="team-who">
                    <strong>{m.name}</strong>
                    <small className="muted">{m.email}</small>
                  </span>
                  <span className={`chip ${m.status === 'active' ? 'ok-chip' : ''}`}>{m.status === 'active' ? t('staffActive') : t('staffInvited')}</span>
                  {m.role === 'owner' ? (
                    <span className="chip">{t('roleOwner')}</span>
                  ) : (
                    <select
                      aria-label={`${t('staffRole')}: ${m.name}`}
                      disabled={locked}
                      value={m.role}
                      onChange={(e) => api.setStaffRole(m.id, e.target.value as StaffRole)}
                    >
                      <option value="admin">{t('roleAdmin')}</option>
                      <option value="dispatcher">{t('roleDispatcher')}</option>
                    </select>
                  )}
                  {m.role !== 'owner' && (
                    <button
                      className={`btn small${confirmId === m.id ? ' danger' : ''}`}
                      disabled={locked}
                      aria-label={`${t('remove')} ${m.name}`}
                      onClick={() => {
                        if (confirmId === m.id) {
                          setConfirmId(null)
                          api.removeStaff(m.id)
                        } else setConfirmId(m.id)
                      }}
                      onBlur={() => setConfirmId((c) => (c === m.id ? null : c))}
                    >
                      {confirmId === m.id ? t('staffConfirm') : t('remove')}
                    </button>
                  )}
                </li>
              ))}
            </ul>
          </Card>
          <Card>
            <h2>{t('permHead')}</h2>
            <dl className="perms">
              {(['owner', 'admin', 'dispatcher'] as StaffRole[]).map((r) => (
                <div key={r}>
                  <dt>{t(ROLE_KEY[r])}</dt>
                  <dd className="muted">{t(PERM_KEY[r])}</dd>
                </div>
              ))}
            </dl>
            <small className="muted">{t('staffOwnerNote')}</small>
          </Card>
        </div>
        <Card className="split-side">
          <form onSubmit={invite}>
            <h2>{t('staffAdd')}</h2>
            <fieldset disabled={locked}>
              <label className="field">
                <span>{t('staffName')}</span>
                <input value={name} onChange={(e) => setName(e.target.value)} required />
              </label>
              <label className="field">
                <span>{t('staffEmail')}</span>
                <input type="email" value={email} onChange={(e) => setEmail(e.target.value)} required />
              </label>
              <label className="field">
                <span>{t('staffRole')}</span>
                <select value={role} onChange={(e) => setRole(e.target.value as StaffRole)}>
                  <option value="admin">{t('roleAdmin')}</option>
                  <option value="dispatcher">{t('roleDispatcher')}</option>
                </select>
              </label>
              <button className="btn primary">{t('staffInvite')}</button>
            </fieldset>
          </form>
        </Card>
      </div>
    </div>
  )
}
