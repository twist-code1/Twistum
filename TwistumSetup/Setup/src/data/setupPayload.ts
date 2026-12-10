import type { SetupPackage } from './setupCatalog'

export type SetupPayload = {
  profiles: string[]
  packages: SetupPackage[]
  settings: Record<string, string>
}

export function buildSetupPayload(input: SetupPayload): SetupPayload {
  return input
}
