import { useId, useMemo, useState } from 'react'
import { useT } from '../session'
import type { Place } from '../types'

interface Props {
  label: string
  value: string
  onChange: (id: string) => void
  places: Place[]
  allowMe?: boolean
  /** Hides the visible label (it stays available to screen readers). */
  compact?: boolean
}

interface Option {
  id: string
  name: string
}

/** Lower is better: exact, then prefix, then word prefix, then contains. */
function rank(name: string, q: string): number {
  const n = name.toLowerCase()
  if (n === q) return 0
  if (n.startsWith(q)) return 1
  if (n.split(/\s+/).some((w) => w.startsWith(q))) return 2
  if (n.includes(q)) return 3
  return 9
}

/** Searchable place input with suggestions ranked best match first. value is a place id (or "me"). */
export default function PlacePicker({ label, value, onChange, places, allowMe, compact }: Props) {
  const t = useT()
  const listId = useId()
  const myLoc = t('myLocation')
  const nameOf = (id: string) => (id === 'me' ? myLoc : (places.find((p) => p.id === id)?.name ?? ''))

  // The input shows what the user is typing; when the selected value changes from outside, show its name.
  const [typed, setTyped] = useState<string | null>(null)
  const [prevValue, setPrevValue] = useState(value)
  if (value !== prevValue) {
    setPrevValue(value)
    setTyped(null)
  }
  const text = typed ?? nameOf(value)
  const [open, setOpen] = useState(false)
  const [active, setActive] = useState(0)

  const options: Option[] = useMemo(() => {
    const q = (typed ?? '').trim().toLowerCase()
    const all: Option[] = [...(allowMe ? [{ id: 'me', name: myLoc }] : []), ...places.map((p) => ({ id: p.id, name: p.name }))]
    if (!q) return all.slice(0, 6)
    return all
      .map((o) => ({ o, r: rank(o.name, q) }))
      .filter((x) => x.r < 9)
      .sort((a, b) => a.r - b.r || a.o.name.localeCompare(b.o.name))
      .map((x) => x.o)
      .slice(0, 6)
  }, [typed, places, allowMe, myLoc])

  function pick(o: Option) {
    setTyped(null)
    setPrevValue(o.id)
    onChange(o.id)
    setOpen(false)
  }

  return (
    <label className={`field combo${compact ? ' compact' : ''}`}>
      <span className={compact ? 'sr-only' : undefined}>{label}</span>
      <input
        value={text}
        role="combobox"
        aria-expanded={open}
        aria-controls={listId}
        aria-autocomplete="list"
        placeholder={t('placeHint')}
        autoComplete="off"
        onFocus={(e) => {
          setOpen(true)
          // Select after the tap has placed the cursor, otherwise the browser clears the selection.
          const el = e.currentTarget
          requestAnimationFrame(() => el.select())
        }}
        onBlur={() => setTimeout(() => setOpen(false), 120)}
        onChange={(e) => {
          setTyped(e.target.value)
          setOpen(true)
          setActive(0)
          const exact = places.find((p) => p.name.toLowerCase() === e.target.value.trim().toLowerCase())
          onChange(exact ? exact.id : '')
        }}
        onKeyDown={(e) => {
          if (e.key === 'ArrowDown') {
            e.preventDefault()
            setActive((a) => Math.min(a + 1, options.length - 1))
          } else if (e.key === 'ArrowUp') {
            e.preventDefault()
            setActive((a) => Math.max(a - 1, 0))
          } else if (e.key === 'Enter' && open && options[active]) {
            e.preventDefault()
            pick(options[active])
          } else if (e.key === 'Escape') {
            setOpen(false)
          }
        }}
      />
      {open && options.length > 0 && (
        <ul className="suggest" id={listId} role="listbox">
          {options.map((o, i) => (
            <li
              key={o.id}
              role="option"
              aria-selected={i === active}
              onPointerDown={(e) => {
                e.preventDefault()
                pick(o)
              }}
            >
              {o.name}
            </li>
          ))}
        </ul>
      )}
    </label>
  )
}
