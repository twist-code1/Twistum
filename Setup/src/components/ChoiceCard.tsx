import styles from './ChoiceCard.module.css'

type ChoiceCardProps = {
  label: string
  description: string
  selected: boolean
  onSelect: () => void
}

function ChoiceCard({ label, description, selected, onSelect }: ChoiceCardProps) {
  return (
    <button
      type="button"
      role="checkbox"
      aria-checked={selected}
      className={`${styles.card}${selected ? ` ${styles.selected}` : ''}`}
      onClick={onSelect}
    >
      <span className={styles.label}>{label}</span>
      <span className={styles.copy}>{description}</span>
    </button>
  )
}

export default ChoiceCard
