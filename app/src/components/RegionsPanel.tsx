import { useState, type FormEvent } from 'react'
import * as api from '../api'
import { useAsync } from '../api/useAsync'
import { useT } from '../session'
import { Card, ErrorState, Loading } from './ui'

/** Regions, their coverage and the moderators assigned to each. */
export default function RegionsPanel() {
  const t = useT()
  const data = useAsync(() => api.listRegions(), [])
  const [name, setName] = useState('')
  const [cities, setCities] = useState('')
  const [pick, setPick] = useState<Record<string, string>>({})
  const [confirmId, setConfirmId] = useState<string | null>(null)

  if (data.error) return <ErrorState onRetry={data.reload} />
  if (!data.data) return <Loading />
  const { regions, moderators, outside } = data.data

  async function add(e: FormEvent) {
    e.preventDefault()
    await api.addRegion(
      name,
      cities.split(',').map((c) => c.trim()),
    )
    setName('')
    setCities('')
  }

  return (
    <div className="split">
      <div className="split-main stack">
        {outside > 0 && <p className="notice">{t('regionOutside', { n: outside })}</p>}
        <div className="region-grid">
          {regions.map((r) => {
            const free = moderators.filter((m) => !r.moderatorIds.includes(m.id))
            const sel = pick[r.id] ?? free[0]?.id ?? ''
            return (
              <Card key={r.id} className="region-card">
                <div className="row between wrap">
                  <h2>{r.name}</h2>
                  <button
                    type="button"
                    className={`btn small${confirmId === r.id ? ' danger' : ''}`}
                    aria-label={`${t('regionRemove')}: ${r.name}`}
                    onClick={() => {
                      if (confirmId === r.id) {
                        setConfirmId(null)
                        api.removeRegion(r.id)
                      } else setConfirmId(r.id)
                    }}
                    onBlur={() => setConfirmId((c) => (c === r.id ? null : c))}
                  >
                    {confirmId === r.id ? t('regionConfirm') : t('regionRemove')}
                  </button>
                </div>
                <small className="muted">{t('regionCovers', { cities: r.cities.join(', ') })}</small>
                <dl className="ts-grid">
                  <div>
                    <dt>{t('covRoutes')}</dt>
                    <dd>{r.published}</dd>
                  </div>
                  <div>
                    <dt>{t('regionPending')}</dt>
                    <dd>{r.pending}</dd>
                  </div>
                  <div>
                    <dt>{t('regionOrgs')}</dt>
                    <dd>{r.organizations}</dd>
                  </div>
                  <div>
                    <dt>{t('regionMods')}</dt>
                    <dd>{r.moderators.length}</dd>
                  </div>
                </dl>
                {r.moderators.length === 0 ? (
                  <p className="warn">{t('regionNoMod')}</p>
                ) : (
                  <ul className="plain mod-chips">
                    {r.moderators.map((m) => (
                      <li key={m.id} className="chip">
                        {m.name}
                        <button
                          type="button"
                          className="chip-x"
                          aria-label={t('regionUnassignAria', { name: m.name })}
                          onClick={() => api.unassignModerator(r.id, m.id)}
                        >
                          ×
                        </button>
                      </li>
                    ))}
                  </ul>
                )}
                {free.length > 0 && (
                  <div className="row">
                    <label className="field grow">
                      <span className="sr-only">{t('regionAssign')}</span>
                      <select value={sel} onChange={(e) => setPick((p) => ({ ...p, [r.id]: e.target.value }))}>
                        {free.map((m) => (
                          <option key={m.id} value={m.id}>
                            {m.name}
                          </option>
                        ))}
                      </select>
                    </label>
                    <button type="button" className="btn small primary" onClick={() => api.assignModerator(r.id, sel)}>
                      {t('regionAssignBtn')}
                    </button>
                  </div>
                )}
              </Card>
            )
          })}
        </div>
      </div>
      <Card className="split-side">
        <form onSubmit={add}>
          <h2>{t('regionAdd')}</h2>
          <label className="field">
            <span>{t('regionName')}</span>
            <input value={name} onChange={(e) => setName(e.target.value)} required />
          </label>
          <label className="field">
            <span>{t('regionCities')}</span>
            <input value={cities} onChange={(e) => setCities(e.target.value)} required />
          </label>
          <button className="btn primary">{t('add')}</button>
        </form>
      </Card>
    </div>
  )
}
