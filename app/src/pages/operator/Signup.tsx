import { useState, type FormEvent } from 'react'
import { useNavigate } from 'react-router-dom'
import * as api from '../../api'
import { Card, PageHead } from '../../components/ui'
import { useSession, useT } from '../../session'
import type { OperatorType } from '../../types'

export default function Signup() {
  const t = useT()
  const nav = useNavigate()
  const { update } = useSession()
  const [name, setName] = useState('')
  const [type, setType] = useState<OperatorType>('toda')
  const [region, setRegion] = useState('')
  const [contact, setContact] = useState('')
  const [busy, setBusy] = useState(false)

  async function submit(e: FormEvent) {
    e.preventDefault()
    setBusy(true)
    const op = await api.registerOperator({ name, type, region, contact })
    update({ operatorId: op.id })
    nav('/operator')
  }

  return (
    <form onSubmit={submit} className="narrow stack">
      <PageHead title={t('operatorSignupTitle')} />
      <Card>
        <label className="field">
          <span>{t('orgName')}</span>
          <input value={name} onChange={(e) => setName(e.target.value)} required />
        </label>
        <label className="field">
          <span>{t('orgType')}</span>
          <select value={type} onChange={(e) => setType(e.target.value as OperatorType)}>
            <option value="toda">{t('typeToda')}</option>
            <option value="jeepney_coop">{t('typeCoop')}</option>
            <option value="bus_company">{t('typeBus')}</option>
            <option value="other">{t('typeOther')}</option>
          </select>
        </label>
        <label className="field">
          <span>{t('region')}</span>
          <input value={region} onChange={(e) => setRegion(e.target.value)} required />
        </label>
        <label className="field">
          <span>{t('contactPerson')}</span>
          <input value={contact} onChange={(e) => setContact(e.target.value)} required />
        </label>
        <label className="field">
          <span>{t('documents')}</span>
          <input type="file" disabled />
        </label>
        <button className="btn primary block" disabled={busy}>
          {t('registerOperator')}
        </button>
      </Card>
    </form>
  )
}
