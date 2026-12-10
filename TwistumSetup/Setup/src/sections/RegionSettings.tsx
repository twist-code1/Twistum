import { useMemo } from 'react'
import Button from '../components/Button'
import { regions, languages, DEFAULT_LANGUAGE, DEFAULT_REGION, DEFAULT_TIMEZONE } from '../data/regions'
import styles from './RegionSettings.module.css'

type Props = {
  settings: Record<string, string>
  onChange: (settings: Record<string, string>) => void
  onBack: () => void
  onNext: () => void
}

function detectLocalTimezone(): string | null {
  try {
    const timezone = Intl.DateTimeFormat().resolvedOptions().timeZone
    return timezone && timezone.length > 0 ? timezone : null
  } catch {
    return null
  }
}

function RegionSettings({ settings, onChange, onBack, onNext }: Props) {
  const language = settings.language ?? DEFAULT_LANGUAGE

  // Suggest the user's actual timezone until they save an explicit choice.
  const localTimezone = useMemo(detectLocalTimezone, [])

  const timezone = settings.timezone ?? localTimezone ?? DEFAULT_TIMEZONE
  const timezoneRegionId = useMemo(
    () => regions.find((item) => item.timezones.some((tz) => tz.id === timezone))?.id,
    [timezone],
  )

  const regionId = settings.region ?? timezoneRegionId ?? DEFAULT_REGION
  const region = regions.find((item) => item.id === regionId) ?? regions[0]

  const effectiveTimezone = region.timezones.some((tz) => tz.id === timezone)
    ? timezone
    : region.timezones[0].id

  const setSetting = (key: string, value: string) => {
    onChange({ ...settings, [key]: value })
  }

  const handleRegionChange = (nextRegionId: string) => {
    const nextRegion = regions.find((item) => item.id === nextRegionId) ?? regions[0]
    const nextTimezone = nextRegion.timezones.some((tz) => tz.id === effectiveTimezone)
      ? effectiveTimezone
      : nextRegion.timezones[0].id
    onChange({ ...settings, region: nextRegionId, timezone: nextTimezone })
  }

  const handleNext = () => {
    // Persist the effective values even if the user kept the defaults.
    onChange({ ...settings, language, region: region.id, timezone: effectiveTimezone })
    onNext()
  }

  const languageLabel = languages.find((lang) => lang.id === language)?.label ?? language
  const timezoneLabel = region.timezones.find((tz) => tz.id === effectiveTimezone)?.label ?? effectiveTimezone

  return (
    <main className={styles.shell}>
      <section className={styles.card} aria-labelledby="region-title">
        <p className={styles.eyebrow}>TWISTUM</p>
        <h1 id="region-title">Region &amp; Language</h1>
        <p className={styles.description}>
          Choose the language, region, and timezone used on this system. You can change them later in system settings.
        </p>

        <div className={styles.layout}>
          <div className={styles.regionPane}>
            <h2 className={styles.paneTitle}>Region</h2>
            <div className={styles.regionList} role="radiogroup" aria-label="Region">
              {regions.map((item) => {
                const selected = item.id === region.id
                return (
                  <button
                    key={item.id}
                    type="button"
                    role="radio"
                    aria-checked={selected}
                    className={`${styles.regionButton}${selected ? ` ${styles.regionSelected}` : ''}`}
                    onClick={() => handleRegionChange(item.id)}
                  >
                    <span className={styles.regionName}>{item.label}</span>
                    <span className={styles.regionCount}>
                      {item.timezones.length} {item.timezones.length === 1 ? 'city' : 'cities'}
                    </span>
                  </button>
                )
              })}
            </div>
          </div>

          <div className={styles.settingsPane}>
            <div className={styles.fields}>
              <label className={styles.field}>
                <span className={styles.fieldLabel}>Language</span>
                <select
                  className={styles.select}
                  value={language}
                  onChange={(event) => setSetting('language', event.target.value)}
                >
                  {languages.map((lang) => (
                    <option key={lang.id} value={lang.id}>
                      {lang.label}
                    </option>
                  ))}
                </select>
              </label>

              <label className={styles.field}>
                <span className={styles.fieldLabel}>Timezone</span>
                <select
                  className={styles.select}
                  value={effectiveTimezone}
                  onChange={(event) => setSetting('timezone', event.target.value)}
                >
                  {region.timezones.map((tz) => (
                    <option key={tz.id} value={tz.id}>
                      {tz.label} ({tz.id})
                    </option>
                  ))}
                </select>
              </label>
            </div>

            <div className={styles.preview}>
              <span className={styles.previewLabel}>Your selection</span>
              <p className={styles.previewText}>
                {languageLabel}
                <span className={styles.previewDivider}>·</span>
                {region.label}
                <span className={styles.previewDivider}>·</span>
                {timezoneLabel}
              </p>
            </div>
          </div>
        </div>

        <div className={styles.footer}>
          <Button onClick={onBack}>back</Button>
          <Button onClick={handleNext}>next</Button>
        </div>
      </section>
    </main>
  )
}

export default RegionSettings
