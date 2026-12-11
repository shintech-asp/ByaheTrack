import { useState, type FormEvent } from 'react'
import * as api from '../../api'
import { useAsync } from '../../api/useAsync'
import CsvImport from '../../components/CsvImport'
import { Card, EmptyState, ErrorState, KindBadge, Loading, PageHead } from '../../components/ui'
import type { Key } from '../../i18n/dict'
import { useDesktop } from '../../lib/useDesktop'
import { useT } from '../../session'
import type { VehicleKind } from '../../types'
import { OperatorHeader, useOperator } from './useOperator'

const STATUS: Record<string, Key> = { approved: 'vehApproved', pending: 'vehPending', suspended: 'vehSuspended' }

export default function Vehicles() {
  const t = useT()
  const desktop = useDesktop()
  const { ops, operator } = useOperator()
  const vehicles = useAsync(() => (operator ? api.listVehicles(operator.id) : Promise.resolve([])), [operator?.id])
  const drivers = useAsync(() => (operator ? api.listDrivers(operator.id) : Promise.resolve([])), [operator?.id])
  const routes = useAsync(() => api.listRoutes(), [])
  const [kind, setKind] = useState<VehicleKind>('jeepney')
  const [plate, setPlate] = useState('')
  const [capacity, setCapacity] = useState('20')
  const [routeId, setRouteId] = useState('')
  const [driverId, setDriverId] = useState('')

  if (ops.error) return <ErrorState onRetry={ops.reload} />
  if (!ops.data || !operator || !vehicles.data || !drivers.data || !routes.data) return <Loading />
  const locked = operator.status !== 'verified'
  const activeDrivers = drivers.data.filter((d) => d.status === 'active')
  const driverName = (id: string) => drivers.data!.find((d) => d.id === id)?.name ?? id
  const routeName = (id?: string) => routes.data!.find((r) => r.id === id)?.name

  async function add(e: FormEvent) {
    e.preventDefault()
    await api.addVehicle({
      operatorId: operator!.id,
      kind,
      plate,
      capacity: Number(capacity) || 1,
      routeId: routeId || undefined,
      driverId: driverId || undefined,
    })
    setPlate('')
  }

  const toggle = (v: (typeof vehicles.data)[number]) =>
    v.status === 'approved' ? (
      <button className="btn small" disabled={locked} onClick={() => api.setVehicleStatus(v.id, 'suspended')}>
        {t('suspend')}
      </button>
    ) : (
      <button className="btn small primary" disabled={locked} onClick={() => api.setVehicleStatus(v.id, 'approved')}>
        {v.status === 'pending' ? t('approve') : t('reinstate')}
      </button>
    )
  const drv = (v: (typeof vehicles.data)[number]) => v.driverIds.map(driverName).join(', ') || '—'

  return (
    <div className="console stack">
      <OperatorHeader operator={operator} operators={ops.data} />
      <PageHead title={t('vehiclesTitle')} />
      {locked && <p className="notice">{t('lockedUntilVerified')}</p>}
      <div className="split">
        <div className="split-main stack">
          <Card className="tablecard">
            {vehicles.data.length === 0 && <EmptyState>{t('noVehicles')}</EmptyState>}
            {vehicles.data.length > 0 && desktop && (
              <table className="dtable">
                <thead>
                  <tr>
                    <th>{t('colVehicle')}</th>
                    <th>{t('colRoute')}</th>
                    <th>{t('colDriver')}</th>
                    <th>{t('colSeats')}</th>
                    <th>{t('colStatus')}</th>
                    <th className="right">{t('colAction')}</th>
                  </tr>
                </thead>
                <tbody>
                  {vehicles.data.map((v) => (
                    <tr key={v.id}>
                      <td>
                        <span className="row">
                          <KindBadge kind={v.kind} />
                          <strong>{v.plate}</strong>
                        </span>
                      </td>
                      <td className="muted">{routeName(v.routeId) ?? '—'}</td>
                      <td className="muted">{drv(v)}</td>
                      <td className="muted">{v.capacity}</td>
                      <td>
                        <span className={`chip veh-${v.status}`}>{t(STATUS[v.status])}</span>
                      </td>
                      <td className="right">{toggle(v)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            )}
            {vehicles.data.length > 0 && !desktop && (
              <ul className="plain list">
                {vehicles.data.map((v) => (
                  <li key={v.id}>
                    <div className="row between wrap">
                      <span className="row wrap">
                        <KindBadge kind={v.kind} />
                        <strong>{v.plate}</strong>
                      </span>
                      <span className={`chip veh-${v.status}`}>{t(STATUS[v.status])}</span>
                    </div>
                    <small className="muted">
                      {routeName(v.routeId) ?? '—'} · {drv(v)} · {v.capacity}
                    </small>
                    <div className="row">{toggle(v)}</div>
                  </li>
                ))}
              </ul>
            )}
          </Card>
        </div>
        <div className="split-side stack">
          <Card>
            <form onSubmit={add}>
              <h2>{t('addVehicle')}</h2>
              <fieldset disabled={locked}>
                <div className="row two">
                  <label className="field">
                    <span>{t('vehicleKind')}</span>
                    <select
                      value={kind}
                      onChange={(e) => {
                        setKind(e.target.value as VehicleKind)
                        setRouteId('')
                      }}
                    >
                      <option value="jeepney">{t('kindJeepney')}</option>
                      <option value="uv">{t('kindUv')}</option>
                      <option value="bus">{t('kindBus')}</option>
                      <option value="tricycle">{t('kindTricycle')}</option>
                    </select>
                  </label>
                  <label className="field">
                    <span>{t('capacity')}</span>
                    <input type="number" min={1} value={capacity} onChange={(e) => setCapacity(e.target.value)} inputMode="numeric" />
                  </label>
                </div>
                <label className="field">
                  <span>{t('plate')}</span>
                  <input value={plate} onChange={(e) => setPlate(e.target.value)} required />
                </label>
                <div className="row two">
                  <label className="field">
                    <span>{t('assignRoute')}</span>
                    <select value={routeId} onChange={(e) => setRouteId(e.target.value)}>
                      <option value="">{t('noneOption')}</option>
                      {routes.data
                        .filter((r) => r.kind === kind)
                        .map((r) => (
                          <option key={r.id} value={r.id}>
                            {r.code} · {r.name}
                          </option>
                        ))}
                    </select>
                  </label>
                  <label className="field">
                    <span>{t('assignDriver')}</span>
                    <select value={driverId} onChange={(e) => setDriverId(e.target.value)}>
                      <option value="">{t('noneOption')}</option>
                      {activeDrivers.map((d) => (
                        <option key={d.id} value={d.id}>
                          {d.name}
                        </option>
                      ))}
                    </select>
                  </label>
                </div>
                <button className="btn primary">{t('add')}</button>
              </fieldset>
            </form>
          </Card>
          <CsvImport kind="vehicles" operatorId={operator.id} locked={locked} existingPlates={vehicles.data.map((v) => v.plate)} />
        </div>
      </div>
    </div>
  )
}
