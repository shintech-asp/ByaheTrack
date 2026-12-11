import { useState, type FormEvent } from 'react'
import * as api from '../api'
import { useT } from '../session'

interface Props {
  targetType: 'route' | 'vehicle'
  targetId: string
  onClose: () => void
}

export default function FlagDialog({ targetType, targetId, onClose }: Props) {
  const t = useT()
  const [reason, setReason] = useState('wrong-path')
  const [details, setDetails] = useState('')
  const [busy, setBusy] = useState(false)
  const [done, setDone] = useState(false)

  async function submit(e: FormEvent) {
    e.preventDefault()
    setBusy(true)
    await api.submitFlag({ targetType, targetId, reason, details })
    setBusy(false)
    setDone(true)
  }

  return (
    <div className="modal-backdrop" role="dialog" aria-modal="true" aria-labelledby="flag-title">
      <form className="modal card" onSubmit={submit}>
        <h2 id="flag-title">{t('flagTitle')}</h2>
        {done ? (
          <>
            <p role="status">{t('flagThanks')}</p>
            <button type="button" className="btn primary" onClick={onClose}>
              {t('close')}
            </button>
          </>
        ) : (
          <>
            <label className="field">
              <span>{t('flagReason')}</span>
              <select value={reason} onChange={(e) => setReason(e.target.value)}>
                <option value="wrong-path">{t('flagWrongPath')}</option>
                <option value="wrong-fare">{t('flagWrongFare')}</option>
                <option value="not-operating">{t('flagNotOperating')}</option>
                <option value="other">{t('flagOther')}</option>
              </select>
            </label>
            <label className="field">
              <span>{t('flagDetails')}</span>
              <textarea value={details} onChange={(e) => setDetails(e.target.value)} rows={3} />
            </label>
            <div className="row">
              <button className="btn primary" disabled={busy}>
                {t('submit')}
              </button>
              <button type="button" className="btn" onClick={onClose}>
                {t('cancel')}
              </button>
            </div>
          </>
        )}
      </form>
    </div>
  )
}
