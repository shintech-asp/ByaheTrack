import { useState, type FormEvent } from 'react'
import { useNavigate } from 'react-router-dom'
import * as api from '../../api'
import { useAsync } from '../../api/useAsync'
import { Card, PageHead } from '../../components/ui'
import { useSession, useT } from '../../session'

export default function Join() {
  const t = useT()
  const nav = useNavigate()
  const { update } = useSession()
  const drivers = useAsync(() => api.listOperators().then(() => api.listDrivers('op-coop')), [])
  const [code, setCode] = useState('')
  const [name, setName] = useState('')
  const [phone, setPhone] = useState('')
  const [error, setError] = useState(false)
  const [welcome, setWelcome] = useState('')
  const demoCode = drivers.data?.find((d) => d.status === 'invited')?.inviteCode

  async function submit(e: FormEvent) {
    e.preventDefault()
    setError(false)
    try {
      const { driver, operator } = await api.acceptInvite(code, name, phone)
      update({ driverId: driver.id })
      setWelcome(t('joinOk', { name: operator.name }))
      setTimeout(() => nav('/driver'), 1200)
    } catch {
      setError(true)
    }
  }

  return (
    <form onSubmit={submit} className="narrow stack">
      <PageHead title={t('joinTitle')} sub={t('joinIntro')} />
      <Card>
        <label className="field">
          <span>{t('inviteCode')}</span>
          <input value={code} onChange={(e) => setCode(e.target.value)} required autoCapitalize="characters" />
        </label>
        {demoCode && <p className="muted">{t('tryCode', { code: demoCode })}</p>}
        <label className="field">
          <span>{t('yourName')}</span>
          <input value={name} onChange={(e) => setName(e.target.value)} required />
        </label>
        <label className="field">
          <span>{t('phone')}</span>
          <input value={phone} onChange={(e) => setPhone(e.target.value)} inputMode="tel" required />
        </label>
        <button className="btn primary block">{t('joinBtn')}</button>
      </Card>
      {error && (
        <p className="warn" role="alert">
          {t('invalidCode')}
        </p>
      )}
      {welcome && (
        <p className="ok" role="status">
          {welcome}
        </p>
      )}
    </form>
  )
}
