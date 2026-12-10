import Button from '../components/Button'
import type { SetupPayload } from '../data/setupPayload'
import { getLanguageLabel, getTimezoneLabel, getRegionById } from '../data/regions'
import styles from './Summary.module.css'

type Props = {
  payload: SetupPayload
  onBack: () => void
  onNext: () => void
}

function Summary({ payload, onBack, onNext }: Props) {
  const profiles = payload.profiles
  const items = payload.packages
  const settings = payload.settings

  const settingsRows = [
    settings.language ? { key: 'Language', value: getLanguageLabel(settings.language) } : null,
    settings.region ? { key: 'Region', value: getRegionById(settings.region)?.label ?? settings.region } : null,
    settings.timezone ? { key: 'Timezone', value: getTimezoneLabel(settings.timezone) } : null,
  ].filter((row): row is { key: string; value: string } => row !== null)

  return (
    <main className={styles.shell}>
      <section className={styles.card}>
        <p className={styles.eyebrow}>TWISTUM</p>
        <h1>Summary</h1>
        <p className={styles.description}>Review the components you picked.</p>
        <div className={styles.scrollArea}>
          {settingsRows.length > 0 ? (
            <div className={styles.panel}>
              <h2>Region &amp; Time</h2>
              {settingsRows.map((row) => (
                <div key={row.key} className={styles.packageRow}>
                  <strong>{row.key}</strong>
                  <span>{row.value}</span>
                </div>
              ))}
            </div>
          ) : null}
          <div className={styles.panel}>
            <h2>Profiles</h2>
            <p>{profiles.join(', ') || 'None selected'}</p>
          </div>
          <div className={styles.panel}>
            <h2>Packages</h2>
            {items.length > 0 ? (
              items.map((item) => (
                <div key={item.id} className={styles.packageRow}>
                  <strong>{item.name}</strong>
                  <span>{item.source} · {item.package}</span>
                </div>
              ))
            ) : (
              <p className={styles.emptyNotice}>
                No components selected — only the system settings above will be applied.
              </p>
            )}
          </div>
        </div>
        <div className={styles.footer}>
          <Button onClick={onBack}>back</Button>
          <Button onClick={onNext}>next</Button>
        </div>
      </section>
    </main>
  )
}

export default Summary