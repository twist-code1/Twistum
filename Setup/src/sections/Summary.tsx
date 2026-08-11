import Button from '../components/Button'
import type { SetupPayload } from '../data/setupPayload'
import styles from './Summary.module.css'

type Props = {
  payload: SetupPayload
  onBack: () => void
  onNext: () => void
}

function Summary({ payload, onBack, onNext }: Props) {
  const profiles = payload.profiles
  const items = payload.packages

  return (
    <main className={styles.shell}>
      <section className={styles.card}>
        <p className={styles.eyebrow}>TWISTUM</p>
        <h1>Summary</h1>
        <p className={styles.description}>Review the components you picked.</p>
        <div className={styles.scrollArea}>
          <div className={styles.panel}>
            <h2>Profiles</h2>
            <p>{profiles.join(', ') || 'None selected'}</p>
          </div>
          <div className={styles.panel}>
            <h2>Packages</h2>
            {items.map((item) => (
              <div key={item.id} className={styles.packageRow}>
                <strong>{item.name}</strong>
                <span>{item.source} · {item.package}</span>
              </div>
            ))}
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