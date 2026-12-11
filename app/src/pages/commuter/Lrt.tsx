import MapView, { hasToken, type MapPin } from '../../components/MapView'
import { Card } from '../../components/ui'
import { lrtPath, lrtStations } from '../../data/lrt'
import { useT } from '../../session'

export default function Lrt() {
  const t = useT()
  const pins: MapPin[] = lrtStations.map((s) => ({ id: s.id, lng: s.lng, lat: s.lat, glyph: '🚆', label: s.name, size: 'sm', color: '#fff' }))
  return (
    <>
      <h1>{t('lrtTitle')}</h1>
      <p className="notice">{t('lrtNote')}</p>
      {!hasToken && <p className="notice">{t('mapNoToken')}</p>}
      <MapView
        label={t('lrtTitle')}
        lines={[{ id: 'lrt1', coords: lrtPath, color: '#2e7d32', width: 5 }]}
        pins={pins}
        fit={lrtPath}
        fitKey="lrt"
        height="40dvh"
      />
      <Card>
        <h2>{t('lrtSchedule')}</h2>
        <p>{t('lrtHours')}</p>
        <p>{t('lrtFrequency')}</p>
      </Card>
      <Card>
        <h2>{t('lrtStations')}</h2>
        <ol className="steps">
          {lrtStations.map((s) => (
            <li key={s.id}>{s.name}</li>
          ))}
        </ol>
      </Card>
    </>
  )
}
