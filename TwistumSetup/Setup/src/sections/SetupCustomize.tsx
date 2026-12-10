import Button from '../components/Button'
import { setupCategories, getPackagesForProfiles } from '../data/setupCatalog'
import styles from './SetupCustomize.module.css'

type Props = {
  profiles: string[]
  selectedPackages: string[]
  onTogglePackage: (id: string) => void
  onBack: () => void
  onNext: () => void
}

function SetupCustomize({ profiles, selectedPackages, onTogglePackage, onBack, onNext }: Props) {
  const allowed = new Set(getPackagesForProfiles(profiles).map((item) => item.id))

  return (
    <main className={styles.shell}>
      <section className={styles.card}>
        <div className={styles.header}>
          <p className={styles.eyebrow}>TWISTUM</p>
          <h1>Setup / Customize</h1>
          <p className={styles.description}>
            Pick the components you want. Profiles only prefill suggestions, you stay in control.
          </p>
        </div>

        <div className={styles.scrollArea}>
          {setupCategories.map((category) => {
            const items = category.packages.filter((item) => allowed.has(item.id))
            if (items.length === 0) return null
            return (
              <section key={category.id} className={styles.categoryCard}>
                <h2>{category.title}</h2>
                <div className={styles.grid}>
                  {items.map((item) => {
                    const selected = selectedPackages.includes(item.id)
                    return (
                      <button
                        key={item.id}
                        type="button"
                        className={`${styles.item}${selected ? ` ${styles.itemSelected}` : ''}`}
                        onClick={() => onTogglePackage(item.id)}
                      >
                        <span className={styles.itemName}>{item.name}</span>
                        <span className={styles.itemDesc}>{item.description}</span>
                        <span className={styles.itemMeta}>{item.source} · {item.package}</span>
                      </button>
                    )
                  })}
                </div>
              </section>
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

export default SetupCustomize
