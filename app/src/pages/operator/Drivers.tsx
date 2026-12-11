import { useState, type FormEvent } from 'react'
import * as api from '../../api'
import { useAsync } from '../../api/useAsync'
import CsvImport from '../../components/CsvImport'
import { Card, EmptyState, ErrorState, Loading, PageHead } from '../../components/ui'
import type { Key } from '../../i18n/dict'
import { useDesktop } from '../../lib/useDesktop'
import { useT } from '../../session'
import { OperatorHeader, useOperator } from './useOperator'

const STATUS: Record<string, Key> = { active: 'driverActive', invited: 'driverInvited', requested: 'driverRequested', removed: 'driverRemoved' }

export default function Drivers() {
  const t = useT()
  const desktop = useDesktop()
  const { ops, operator } = useOperator()
  const drivers = useAsync(() => (operator ? api.listDrivers(operator.id) : Promise.resolve([])), [operator?.id])
  const [name, setName] = useState('')
  const [phone, setPhone] = useState('')

  if (ops.error) return <ErrorState onRetry={ops.reload} />
  if (!ops.data || !operator || !drivers.data) return <Loading />
  const locked = operator.status !== 'verified'
  const requests = drivers.data.filter((d) => d.status === 'requested')
  const roster = drivers.data.filter((d) => d.status !== 'requested')

  async function add(e: FormEvent) {
    e.preventDefault()
    await api.addDriver(operator!.id, name, phone)
    setName('')
    setPhone('')
  }
  const contact = (d: (typeof roster)[number]) => (d.status === 'invited' && d.inviteCode ? t('inviteCodeLabel', { code: d.inviteCode }) : d.phone || '—')
  const action = (d: (typeof roster)[number]) => (
    <button className="btn small" onClick={() => api.setDriverStatus(d.id, 'removed')}>
      {d.status === 'invited' ? t('remove') : t('deactivate')}
    </button>
  )

  return (
    <div className="console stack">
      <OperatorHeader operator={operator} operators={ops.data} />
      <PageHead title={t('driversTitle')} />
      {locked && <p className="notice">{t('lockedUntilVerified')}</p>}
      <div className="split">
        <div className="split-main stack">
          {requests.length > 0 && (
            <Card>
              <h2>{t('joinRequests')}</h2>
              <ul className="plain list">
                {requests.map((d) => (
                  <li key={d.id} className="row between wrap">
                    <span>{d.name}</span>
                    <span className="row">
                      <button className="btn small primary" disabled={locked} onClick={() => api.setDriverStatus(d.id, 'active')}>
                        {t('approve')}
                      </button>
                      <button className="btn small" disabled={locked} onClick={() => api.setDriverStatus(d.id, 'removed')}>
                        {t('reject')}
                      </button>
                    </span>
                  </li>
                ))}
              </ul>
            </Card>
          )}
          <Card className="tablecard">
            {roster.length === 0 && <EmptyState>{t('noDrivers')}</EmptyState>}
            {roster.length > 0 && desktop && (
              <table className="dtable">
                <thead>
                  <tr>
                    <th>{t('colName')}</th>
                    <th>{t('colContact')}</th>
                    <th>{t('colStatus')}</th>
                    <th className="right">{t('colAction')}</th>
                  </tr>
                </thead>
                <tbody>
                  {roster.map((d) => (
                    <tr key={d.id}>
                      <td>
                        <strong>{d.name || '—'}</strong>
                      </td>
                      <td className="muted">{contact(d)}</td>
                      <td>
                        <span className={`chip st-${d.status}`}>{t(STATUS[d.status])}</span>
                      </td>
                      <td className="right">{action(d)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            )}
            {roster.length > 0 && !desktop && (
              <ul className="plain list">
                {roster.map((d) => (
                  <li key={d.id} className="row between wrap">
                    <span>
                      <strong>{d.name || '—'}</strong>
                      <br />
                      <small className="muted">{contact(d)}</small>
                    </span>
                    <span className="row">
                      <span className={`chip st-${d.status}`}>{t(STATUS[d.status])}</span>
                      {action(d)}
                    </span>
                  </li>
                ))}
              </ul>
            )}
          </Card>
        </div>
        <div className="split-side stack">
          <Card>
            <form onSubmit={add}>
              <h2>{t('addDriver')}</h2>
              <fieldset disabled={locked}>
                <label className="field">
                  <span>{t('driverName')}</span>
                  <input value={name} onChange={(e) => setName(e.target.value)} required />
                </label>
                <label className="field">
                  <span>{t('phone')}</span>
                  <input value={phone} onChange={(e) => setPhone(e.target.value)} inputMode="tel" required />
                </label>
                <div className="row">
                  <button className="btn primary">{t('add')}</button>
                  <button type="button" className="btn" onClick={() => api.inviteDriver(operator.id)}>
                    {t('inviteDriver')}
                  </button>
                </div>
              </fieldset>
            </form>
          </Card>
          <CsvImport kind="drivers" operatorId={operator.id} locked={locked} />
        </div>
      </div>
    </div>
  )
}
