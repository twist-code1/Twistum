import { useState } from 'react'
import { useOnboarding } from '../hooks/useOnboarding'
import type { SetupPayload } from '../data/setupPayload'
import { buildSetupPayload } from '../data/setupPayload'
import { getPackageById } from '../data/setupCatalog'
import Installation from './Installation'
import ProfileSelection from './ProfileSelection'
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

  if (step === 0) return <Welcome onContinue={next} />

  if (step === 1) {
    return (
      <ProfileSelection
        onBack={back}
        onContinue={(profiles) => {
          setSetupPayload((current) =>
            buildSetupPayload({
              ...current,
              profiles,
              packages: [],
              settings: {},
            }),
          )
          next()
        }}
      />
    )
  }

  if (step === 2) {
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

  if (step === 3) {
    return (
      <Summary
        payload={setupPayload}
        onBack={back}
        onNext={next}
      />
    )
  }

  if (step === 4) {
    return <Installation payload={setupPayload} onBack={back} onNext={next} />
  }

  return <Completion onRestart={reset} />
}
