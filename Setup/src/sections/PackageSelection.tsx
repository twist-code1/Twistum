import Button from '../components/Button'
import { getPackagesForProfiles } from '../data/packageCatalog'
import styles from './PackageSelection.module.css'

type PackageSelectionProps = {
  profiles: string[]
  selectedPackages: string[]
  onTogglePackage: (packageId: string) => void
  onBack: () => void
  onNext: () => void
}

function PackageSelection({
  profiles,
  selectedPackages,
  onTogglePackage,
  onBack,
  onNext,
}: PackageSelectionProps) {
  const packages = getPackagesForProfiles(profiles)

  return (
    <main className={styles.shell}>
      <section className={styles.card} aria-labelledby="packages-title">
        <p className={styles.eyebrow}>TWISTUM</p>
        <h1 id="packages-title">Package Selection</h1>

        <p className={styles.description}>
          Pick the apps and tools you want installed for the profiles you chose.
        </p>

        <div className={styles.metaRow}>
          <span>{profiles.length > 0 ? profiles.join(', ') : 'No profiles selected'}</span>
          <span>{selectedPackages.length} selected</span>
        </div>

        <div className={styles.list}>
          {packages.map((item) => {
            const selected = selectedPackages.includes(item.id)

            return (
              <button
                key={item.id}
                type="button"
                className={`${styles.item}${selected ? ` ${styles.itemSelected}` : ''}`}
                onClick={() => onTogglePackage(item.id)}
              >
                <div className={styles.itemTop}>
                  <div>
                    <h2>{item.name}</h2>
                    <p>{item.description}</p>
                  </div>
                  <span className={styles.category}>{item.category}</span>
                </div>

                <div className={styles.itemBottom}>
                  <span>{item.source}</span>
                  <span>{item.package}</span>
                </div>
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

export default PackageSelection
