import * as api from '../api'
import { useAsync } from '../api/useAsync'
import type { Key } from '../i18n/dict'
import { useT } from '../session'
import type { BadgeId, LevelId } from '../types'
import Icon, { type IconName } from './Icon'
import { Card, ErrorState, Loading } from './ui'

export const LEVEL_KEY: Record<LevelId, Key> = { newcomer: 'levelNewcomer', contributor: 'levelContributor', mapper: 'levelMapper', trusted: 'levelTrusted' }
const BADGE_ICON: Record<BadgeId, IconName> = { firstRoute: 'route', approved: 'shield', master: 'map', voice: 'users', eyes: 'radar', trusted: 'nav' }
const BADGE_NAME: Record<BadgeId, Key> = {
  firstRoute: 'badge_firstRoute',
  approved: 'badge_approved',
  master: 'badge_master',
  voice: 'badge_voice',
  eyes: 'badge_eyes',
  trusted: 'badge_trusted',
}
const BADGE_DESC: Record<BadgeId, Key> = {
  firstRoute: 'badge_firstRoute_d',
  approved: 'badge_approved_d',
  master: 'badge_master_d',
  voice: 'badge_voice_d',
  eyes: 'badge_eyes_d',
  trusted: 'badge_trusted_d',
}

/** Points, level, progress to the next level and the badge shelf. */
export default function Reputation() {
  const t = useT()
  const rep = useAsync(() => api.getReputation(), [])
  if (rep.error) return <ErrorState onRetry={rep.reload} />
  if (!rep.data) return <Loading />
  const r = rep.data
  return (
    <Card className="rep">
      <div className="rep-top">
        <div>
          <span className="chip level-chip">{t(LEVEL_KEY[r.level])}</span>
          <h2 className="rep-title">{t('repTitle')}</h2>
        </div>
        <strong className="rep-points">{t('repPoints', { n: r.points })}</strong>
      </div>
      {r.next ? (
        <>
          <div
            className="bar-track rep-bar"
            role="progressbar"
            aria-valuemin={0}
            aria-valuemax={100}
            aria-valuenow={r.next.pct}
            aria-valuetext={t('repValue', { points: r.points, need: r.next.need, level: t(LEVEL_KEY[r.next.level]) })}
            aria-label={t('repTitle')}
          >
            <span className="bar-fill" style={{ width: `${r.next.pct}%`, background: 'var(--brand)' }} />
          </div>
          <small className="muted">{t('repNext', { n: r.next.need, level: t(LEVEL_KEY[r.next.level]) })}</small>
        </>
      ) : (
        <small className="ok">{t('repTop')}</small>
      )}

      <details className="rep-how">
        <summary>
          {t('repBadges')} · {t('repBadgesCount', { n: r.badges.filter((b) => b.earned).length, total: r.badges.length })}
        </summary>
        <ul className="plain badge-grid">
          {r.badges.map((b) => (
            <li key={b.id} className={`badge-card${b.earned ? ' earned' : ''}`}>
              <span className="badge-icon" aria-hidden="true">
                <Icon name={BADGE_ICON[b.id]} size={22} />
              </span>
              <strong>{t(BADGE_NAME[b.id])}</strong>
              <small className="muted">{t(BADGE_DESC[b.id])}</small>
              <small className={b.earned ? 'ok' : 'muted'}>{b.earned ? t('repEarned') : t('repProgress', { have: b.have, goal: b.goal })}</small>
            </li>
          ))}
        </ul>
      </details>

      <details className="rep-how">
        <summary>{t('repHow')}</summary>
        <ul className="plain">
          <li>{t('repHowRoute')}</li>
          <li>{t('repHowApproved')}</li>
          <li>{t('repHowReview')}</li>
          <li>{t('repHowReport')}</li>
        </ul>
      </details>
    </Card>
  )
}
