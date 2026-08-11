import Button from '../components/Button'
import styles from './ProfileSetup.module.css'

type ProfileSetupProps = {
  profile: string
  value: string
  onChange: (value: string) => void
  onBack: () => void
  onNext: () => void
}

const profileOptions: Record<string, string[]> = {
  Development: ['Editor + Terminal', 'Full Stack Tools', 'Minimal Setup'],
  Gaming: ['Performance Mode', 'Balanced Mode', 'Battery Saver'],
  Study: ['Focus Mode', 'Note Taking', 'Quiet Mode'],
  Creative: ['Balanced', 'Focus Workspace', 'Media Tools'],
  General: ['Balanced', 'Minimal', 'Custom'],
}

function ProfileSetup({ profile, value, onChange, onBack, onNext }: ProfileSetupProps) {
  return (
    <main className={styles.shell}>
      <section className={styles.card} aria-labelledby="profile-setup-title">
        <p className={styles.eyebrow}>TWISTUM</p>
        <h1 id="profile-setup-title">{profile}</h1>
        <p className={styles.description}>Choose one setup for this profile.</p>

        <div className={styles.options}>
          {(profileOptions[profile] ?? ['Default']).map((option) => {
            const active = value === option

            return (
              <button
                key={option}
                type="button"
                className={`${styles.option}${active ? ` ${styles.optionActive}` : ''}`}
                onClick={() => onChange(option)}
              >
                {option}
              </button>
            )
          })}
        </div>

        <div className={styles.footer}>
          <Button onClick={onBack}>back</Button>
          <Button onClick={onNext}>next</Button>
        </div>
      </section>
    </main>
  )
}

export default ProfileSetup
