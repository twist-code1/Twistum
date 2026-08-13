import { useState } from 'react'
import { useOnboarding } from '../hooks/useOnboarding'
import type { SetupPayload } from '../data/setupPayload'
import { buildSetupPayload } from '../data/setupPayload'
import { getPackageById } from '../data/setupCatalog'
import { persistSetupData } from '../lib/setupStore'
import Installation from './Installation'
import ProfileSelection from './ProfileSelection'
import RegionSettings from './RegionSettings'
import SetupCustomize from './SetupCustomize'
import Summary from './Summary'
import Welcome from './Welcome'
import Completion from './Completion'

export default function OnboardingSection() {
  const { step, next, back, reset } = useOnboarding()
  const [setupPayload, setSetupPayload] = useState<SetupPayload>({
    profiles: [],
    packages: [],
    settings: {},
  })

  const handleExit = () => {
    const electronAPI = (window as Window & { electronAPI?: { quitApp?: () => void } }).electronAPI
    if (electronAPI?.quitApp) {
      electronAPI.quitApp()
    }
  }

  if (step === 0) return <Welcome onContinue={next} />

  if (step === 1) {
    return (
      <RegionSettings
        settings={setupPayload.settings}
        onChange={(settings) => {
          const updated = buildSetupPayload({
            ...setupPayload,
            settings,
          })
          setSetupPayload(updated)
          persistSetupData(updated)
        }}
        onBack={back}
        onNext={next}
      />
    )
  }

  if (step === 2) {
    return (
      <ProfileSelection
        onBack={back}
        onContinue={(profiles) => {
          setSetupPayload((current) =>
            buildSetupPayload({
              ...current,
              profiles,
              packages: [],
            }),
          )
          next()
        }}
      />
    )
  }

  if (step === 3) {
    return (
      <SetupCustomize
        profiles={setupPayload.profiles}
        selectedPackages={setupPayload.packages.map((item) => item.id)}
        onTogglePackage={(id) =>
          setSetupPayload((current) => {
            const exists = current.packages.some((item) => item.id === id)
            const packageItem = getPackageById(id)

            if (!packageItem) {
              return current
            }

            return buildSetupPayload({
              ...current,
              packages: exists
                ? current.packages.filter((item) => item.id !== id)
                : [...current.packages, packageItem],
            })
          })
        }
        onBack={back}
        onNext={next}
      />
    )
  }

  if (step === 4) {
    return (
      <Summary
        payload={setupPayload}
        onBack={back}
        onNext={next}
      />
    )
  }

  if (step === 5) {
    return <Installation payload={setupPayload} onBack={back} onNext={next} />
  }

  return <Completion onRestart={reset} onExit={handleExit} />
}
