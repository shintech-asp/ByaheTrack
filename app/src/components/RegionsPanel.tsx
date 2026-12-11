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
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')

  if (data.error) return <ErrorState onRetry={data.reload} />
  if (!data.data) return <Loading />
  const { regions, moderators, outside } = data.data

  async function act(fn: () => Promise<void>) {
    if (busy) return
    setBusy(true)
    setError('')
    try {
      await fn()
    } catch {
      setError(t('modActionFailed'))
    } finally {
      setBusy(false)
    }
  }

  async function add(e: FormEvent) {
    e.preventDefault()
    await act(async () => {
      const res = await api.addRegion(
        name,
        cities.split(',').map((c) => c.trim()),
      )
      if (res.ok) {
        setName('')
        setCities('')
      } else
        setError(
          res.error === 'empty' ? t('regionErrEmpty') : res.error === 'dup' ? t('regionErrDup') : t('regionErrTown', { towns: (res.towns ?? []).join(', ') }),
        )
    })
  }

  return (
    <div className="split">
      <div className="split-main stack">
        {outside > 0 && <p className="notice">{t('regionOutside', { n: outside })}</p>}
        <div className="region-grid">
          {regions.map((r) => {
            const free = moderators.filter((m) => !r.moderatorIds.includes(m.id))
            const sel = free.some((m) => m.id === pick[r.id]) ? pick[r.id] : (free[0]?.id ?? '')
            return (
              <Card key={r.id} className="region-card">
                <div className="row between wrap">
                  <h2>{r.name}</h2>
                  <button
                    type="button"
                    className={`btn small${confirmId === r.id ? ' danger' : ''}`}
                    aria-label={confirmId === r.id ? t('regionConfirmAria', { name: r.name }) : `${t('regionRemove')}: ${r.name}`}
                    disabled={busy}
                    onClick={() => {
                      if (confirmId === r.id) {
                        setConfirmId(null)
                        act(() => api.removeRegion(r.id))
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
                {free.length === 0 && <small className="muted">{t('regionAllAssigned')}</small>}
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
                    <button type="button" className="btn small primary" disabled={busy || !sel} onClick={() => act(() => api.assignModerator(r.id, sel))}>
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
          {error && (
            <p className="warn" role="alert">
              {error}
            </p>
          )}
          <button className="btn primary" disabled={busy}>
            {t('add')}
          </button>
        </form>
      </Card>
    </div>
  )
}
