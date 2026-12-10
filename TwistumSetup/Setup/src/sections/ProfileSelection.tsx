import Button from '../components/Button'
import ChoiceCard from '../components/ChoiceCard'
import {
  onboardingHeading,
  onboardingOptions,
  onboardingPrompt,
  onboardingTitle,
} from '../data/onboarding'
import { useProfileSelection } from '../hooks/useProfileSelection'
import styles from './ProfileSelection.module.css'

type ProfileSelectionProps = {
  initialProfiles?: string[]
  onBack: () => void
  onContinue: (profiles: string[]) => void
}

function ProfileSelection({ initialProfiles, onBack, onContinue }: ProfileSelectionProps) {
  const { selected, saved, warning, toggleOption, handleNext, handleBack } = useProfileSelection(initialProfiles)

  return (
    <main className={styles.shell}>
      <section className={styles.card} aria-labelledby="twistum-title">
        <div className={styles.brandMark} aria-hidden="true">
          <span />
          <span />
          <span />
        </div>

        <p className={styles.eyebrow}>{onboardingTitle}</p>
        <h1 id="twistum-title">{onboardingHeading}</h1>

        <div className={styles.promptBlock}>
          <p className={styles.prompt}>{onboardingPrompt}</p>
          <div className={styles.optionGrid} role="group" aria-label="Twistum use case">
            {onboardingOptions.map((option) => (
              <ChoiceCard
                key={option.key}
                label={option.key}
                description={option.description}
                selected={selected.includes(option.key)}
                onSelect={() => toggleOption(option.key)}
              />
            ))}
          </div>
        </div>

        <div className={styles.footerRow}>
          <p className={styles.selectionNote}>
            Selected:{' '}
            <span>{selected.length > 0 ? selected.join(', ') : 'Choose one or more options'}</span>
          </p>
          <div className={styles.actionStack}>
            {warning ? <span className={styles.warningHint}>{warning}</span> : null}
            {saved ? <span className={styles.savedHint}>saved</span> : null}
            <div className={styles.buttonRow}>
              <Button onClick={() => { handleBack(); onBack(); }}>back</Button>
              <Button
                onClick={() => {
                  handleNext()
                  if (selected.length > 0) {
                    onContinue(selected)
                  }
                }}
              >
                next
              </Button>
            </div>
          </div>
        </div>
      </section>
    </main>
  )
}

export default ProfileSelection
