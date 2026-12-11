import type { ReactNode } from 'react'
import { useT } from '../session'
import type { AvailabilityLevel, SeatStatus, Verification, VehicleKind } from '../types'
import type { Key } from '../i18n/dict'

export const KIND_GLYPH: Record<VehicleKind, string> = { jeepney: '🚙', uv: '🚐', bus: '🚌', tricycle: '🛺' }
export const KIND_COLOR: Record<VehicleKind, string> = { jeepney: '#1d6fd1', uv: '#7a3fc4', bus: '#c4541d', tricycle: '#1a7f5a' }
const KIND_KEY: Record<VehicleKind, Key> = { jeepney: 'kindJeepney', uv: 'kindUv', bus: 'kindBus', tricycle: 'kindTricycle' }

export function KindBadge({ kind }: { kind: VehicleKind }) {
  const t = useT()
  return (
    <span className="chip kind">
      <span aria-hidden="true">{KIND_GLYPH[kind]}</span> {t(KIND_KEY[kind])}
    </span>
  )
}

export function kindLabel(kind: VehicleKind, t: ReturnType<typeof useT>) {
  return t(KIND_KEY[kind])
}

const SEAT: Record<SeatStatus, { key: Key; mark: string }> = {
  empty: { key: 'seatEmpty', mark: '●' },
  filling: { key: 'seatFilling', mark: '◐' },
  full: { key: 'seatFull', mark: '○' },
}

export function SeatBadge({ seat }: { seat: SeatStatus }) {
  const t = useT()
  return (
    <span className={`chip seat seat-${seat}`}>
      <span aria-hidden="true">{SEAT[seat].mark}</span> {t(SEAT[seat].key)}
    </span>
  )
}

const AVAIL: Record<AvailabilityLevel, { key: Key; mark: string }> = {
  many: { key: 'availMany', mark: '●●●' },
  few: { key: 'availFew', mark: '●●○' },
  none: { key: 'availNone', mark: '○○○' },
  norecent: { key: 'availNoRecent', mark: '?' },
}

export function AvailabilityBadge({ level }: { level: AvailabilityLevel }) {
  const t = useT()
  return (
    <span className={`chip avail avail-${level}`}>
      <span aria-hidden="true">{AVAIL[level].mark}</span> {t(AVAIL[level].key)}
    </span>
  )
}

const VER: Record<Verification, Key> = {
  reported: 'verReported',
  community: 'verCommunity',
  official: 'verOfficial',
  operator: 'verOperator',
}

export function VerificationChip({ v }: { v: Verification }) {
  const t = useT()
  return <span className={`chip ver ver-${v}`}>{t(VER[v])}</span>
}

export function Loading() {
  const t = useT()
  return (
    <div className="skeletons" role="status" aria-label={t('loading')}>
      <div className="skeleton tall" />
      <div className="skeleton" />
      <div className="skeleton" />
    </div>
  )
}

export function ErrorState({ onRetry }: { onRetry?: () => void }) {
  const t = useT()
  return (
    <div className="state error" role="alert">
      <strong>{t('errorTitle')}</strong>
      <p>{t('errorBody')}</p>
      {onRetry && (
        <button className="btn" onClick={onRetry}>
          {t('retry')}
        </button>
      )}
    </div>
  )
}

export function EmptyState({ children }: { children: ReactNode }) {
  return <p className="state empty">{children}</p>
}

export function PageHead({ title, sub, actions }: { title: ReactNode; sub?: ReactNode; actions?: ReactNode }) {
  return (
    <div className="pagehead">
      <div>
        <h1>{title}</h1>
        {sub && <p className="muted">{sub}</p>}
      </div>
      {actions && <div className="pagehead-actions">{actions}</div>}
    </div>
  )
}

export function RouteStatusChip({ status }: { status: 'published' | 'pending' | 'rejected' | 'needs_info' }) {
  const t = useT()
  const label =
    status === 'published'
      ? t('routePublished')
      : status === 'rejected'
        ? t('routeRejected')
        : status === 'needs_info'
          ? t('routeNeedsInfo')
          : t('routePending')
  return <span className={`chip ${status === 'published' ? 'ok-chip' : status === 'rejected' ? 'bad-chip' : ''}`}>{label}</span>
}

export function Card({ children, className = '' }: { children: ReactNode; className?: string }) {
  return <section className={`card ${className}`}>{children}</section>
}

export function ageText(seconds: number, t: ReturnType<typeof useT>) {
  return t('updatedAgo', { n: seconds })
}
