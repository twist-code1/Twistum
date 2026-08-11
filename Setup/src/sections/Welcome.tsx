import Button from '../components/Button'
import styles from './Welcome.module.css'

type WelcomeProps = {
  onContinue: () => void
}

function Welcome({ onContinue }: WelcomeProps) {
  return (
    <main className={styles.shell}>
      <section className={styles.card} aria-labelledby="welcome-title">
        <div className={styles.topRow}>
          <div className={styles.brandMark} aria-hidden="true">
            <span />
            <span />
          </div>
          <p className={styles.meta}>Twistum setup</p>
        </div>

        <div className={styles.content}>
          <p className={styles.eyebrow}>Welcome</p>
          <h1 id="welcome-title">Prepare your system</h1>
          <p className={styles.description}>
            Let’s set up Twistum with a clean starting point. You can choose a profile,
            adjust the feel, and continue into the main setup flow.
          </p>
        </div>

        <div className={styles.footer}>
          <p className={styles.helper}>This is the first screen of the installer.</p>
          <Button onClick={onContinue}>continue</Button>
        </div>
      </section>
    </main>
  )
}

export default Welcome
