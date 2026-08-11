import { useState } from 'react'
import type { OnboardingOption } from '../data/onboarding'
import { persistPackagesData } from '../lib/packages'

export function useProfileSelection() {
  const [selected, setSelected] = useState<OnboardingOption[]>([])
  const [saved, setSaved] = useState(false)
  const [warning, setWarning] = useState('')

  const toggleOption = (option: OnboardingOption) => {
    setSelected((current) =>
      current.includes(option)
        ? current.filter((item) => item !== option)
        : [...current, option],
    )
  }

  const handleNext = () => {
    if (selected.length === 0) {
      setWarning('Choose at least one option before continuing.')
      setSaved(false)
      return
    }

    setWarning('')
    persistPackagesData(selected)
    setSaved(true)
  }

  const handleBack = () => {
    setWarning('')
    setSaved(false)
  }

  return {
    selected,
    saved,
    warning,
    toggleOption,
    handleNext,
    handleBack,
  }
}
