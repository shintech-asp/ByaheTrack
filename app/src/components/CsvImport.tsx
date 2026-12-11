import { useMemo, useState } from 'react'
import * as api from '../api'
import { parseCsv } from '../lib/csv'
import { useT } from '../session'
import type { VehicleKind } from '../types'

const KINDS: VehicleKind[] = ['jeepney', 'uv', 'bus', 'tricycle']

type DriverRow = { name: string; phone: string }
type VehicleRow = { plate: string; kind: VehicleKind; capacity: number }

interface Props {
  kind: 'drivers' | 'vehicles'
  operatorId: string
  locked: boolean
  existingPlates?: string[]
}

/** Paste or upload a CSV, see which rows are valid, then import only the valid ones. */
export default function CsvImport({ kind, operatorId, locked, existingPlates = [] }: Props) {
  const t = useT()
  const [text, setText] = useState('')
  const [done, setDone] = useState<number | null>(null)
  const [busy, setBusy] = useState(false)

  const plateKey = (p: string) => p.replace(/[\s-]/g, '').toUpperCase()
  const plates = existingPlates.join('|')
  const parsed = useMemo(() => {
    const rows = parseCsv(text).filter((r, i) => !(i === 0 && ['name', 'plate', 'pangalan', 'plaka'].includes(r.cells[0]?.toLowerCase())))
    const seen = new Set(plates ? plates.split('|').map(plateKey) : [])
    const phones = new Set<string>()
    const ok: (DriverRow | VehicleRow)[] = []
    const bad: { line: number; why: string }[] = []
    for (const r of rows) {
      const [a, b, c] = r.cells
      if (kind === 'drivers') {
        if (!a || !b) bad.push({ line: r.line, why: t('csvMissing') })
        else if (phones.has(b.replace(/\D/g, ''))) bad.push({ line: r.line, why: t('csvDup') })
        else {
          phones.add(b.replace(/\D/g, ''))
          ok.push({ name: a, phone: b })
        }
      } else {
        const k = (b || '').toLowerCase() as VehicleKind
        const cap = Number(c)
        if (!a || !b || !c) bad.push({ line: r.line, why: t('csvMissing') })
        else if (!KINDS.includes(k)) bad.push({ line: r.line, why: t('csvBadKind') })
        else if (!Number.isFinite(cap) || cap < 1 || cap > 100) bad.push({ line: r.line, why: t('csvBadSeats') })
        else if (seen.has(plateKey(a))) bad.push({ line: r.line, why: t('csvDup') })
        else {
          seen.add(plateKey(a))
          ok.push({ plate: a, kind: k, capacity: Math.round(cap) })
        }
      }
    }
    return { ok, bad }
  }, [text, kind, plates, t])

  const template = kind === 'drivers' ? 'name,phone\nJuan Dela Cruz,09171234567\n' : 'plate,type,seats\nABC 1234,jeepney,22\n'
  const href = `data:text/csv;charset=utf-8,${encodeURIComponent(template)}`

  async function run() {
    setBusy(true)
    try {
      const n =
        kind === 'drivers' ? await api.importDrivers(operatorId, parsed.ok as DriverRow[]) : await api.importVehicles(operatorId, parsed.ok as VehicleRow[])
      setDone(n)
      setText('')
    } finally {
      setBusy(false)
    }
  }

  return (
    <details className="card csv">
      <summary>{t('csvTitle')}</summary>
      <p className="muted">{kind === 'drivers' ? t('csvDriversHint') : t('csvVehiclesHint')}</p>
      <fieldset disabled={locked}>
        <div className="row wrap">
          <label className="btn small filebtn">
            {t('csvChoose')}
            <input
              type="file"
              accept=".csv,text/csv"
              className="sr-only"
              onChange={async (e) => {
                const f = e.target.files?.[0]
                if (f) {
                  setDone(null)
                  setText(await f.text())
                }
                e.target.value = ''
              }}
            />
          </label>
          <a className="link" href={href} download={`${kind}-template.csv`}>
            {t('csvTemplate')}
          </a>
        </div>
        <label className="field">
          <span>{t('csvPaste')}</span>
          <textarea
            rows={4}
            value={text}
            onChange={(e) => {
              setDone(null)
              setText(e.target.value)
            }}
          />
        </label>
        {text.trim() && (
          <div role="status">
            <p>
              <strong>{t('csvPreview', { ok: parsed.ok.length, bad: parsed.bad.length })}</strong>
            </p>
            {parsed.ok.length > 500 && <p className="warn">{t('csvTooMany')}</p>}
            {parsed.bad.length > 0 && (
              <ul className="plain warn">
                {parsed.bad.slice(0, 5).map((b) => (
                  <li key={b.line}>{t('csvLine', { n: b.line, why: b.why })}</li>
                ))}
                {parsed.bad.length > 5 && <li>{t('csvMoreProblems', { n: parsed.bad.length - 5 })}</li>}
              </ul>
            )}
          </div>
        )}
        {done !== null && (
          <p className="ok" role="status">
            {t('csvDone', { n: done })} {kind === 'vehicles' && t('csvImportedNeedsApproval')}
          </p>
        )}
        <button type="button" className="btn primary" disabled={busy || parsed.ok.length === 0} onClick={run}>
          {t('csvImport', { n: parsed.ok.length })}
        </button>
      </fieldset>
    </details>
  )
}
