import Button from '../components/Button'

import styles from './Completion.module.css'

type CompletionProps = {
  onRestart: () => void
  onExit: () => void
}

function Completion({ onRestart, onExit }: CompletionProps) {
  return (
    <main className={styles.shell}>
      <section className={styles.card} aria-labelledby="completion-title">
        <div className={styles.badge}>Setup complete</div>
        <h1 id="completion-title">Loading finished</h1>

        <div className={styles.status}>
          <span className={styles.dot} aria-hidden="true" />
          <span>All requested components were installed successfully.</span>
        </div>

        <p className={styles.description}>
          Your workstation is ready. You can restart the setup flow or exit the installer.
        </p>

        <div className={styles.footer}>
          <Button onClick={onRestart}>Run again</Button>
          <Button onClick={onExit}>Exit</Button>
        </div>
      </section>
    </main>
  )
}

export default Completion
