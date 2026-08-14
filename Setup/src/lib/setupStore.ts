import type { SetupPayload } from '../data/setupPayload'
import { getPackageById } from '../data/setupCatalog'
import { onboardingOptions } from '../data/onboarding'
import { languages, regions } from '../data/regions'

export const SETUP_DATA_STORAGE_KEY = 'twistum-setup-data'

export function persistSetupData(payload: SetupPayload): SetupPayload {
  const json = JSON.stringify(payload, null, 2)

  if (typeof window !== 'undefined') {
    window.localStorage.setItem(SETUP_DATA_STORAGE_KEY, json)

    const bridge = (window as Window & {
      electronAPI?: { saveSetupData?: (data: string) => void }
    }).electronAPI

    bridge?.saveSetupData?.(json)
  }

  return payload
}

const validProfileKeys = new Set<string>(onboardingOptions.map((option) => option.key))
const validLanguageIds = new Set<string>(languages.map((lang) => lang.id))
const validRegionIds = new Set(regions.map((region) => region.id))
const validTimezoneIds = new Set(regions.flatMap((region) => region.timezones.map((tz) => tz.id)))

/**
 * Validates and normalizes a payload read from disk. Unknown profiles,
 * packages, and settings values are dropped so stale or corrupted data never
 * breaks the wizard. Package entries are re-resolved against the current
 * catalog, which also keeps them in sync with catalog changes.
 */
export function sanitizeSetupPayload(input: Partial<SetupPayload> | null | undefined): SetupPayload | null {
  if (!input || typeof input !== 'object') {
    return null
  }

  const profiles: string[] = []
  if (Array.isArray(input.profiles)) {
    for (const profile of input.profiles) {
      if (typeof profile === 'string' && validProfileKeys.has(profile) && !profiles.includes(profile)) {
        profiles.push(profile)
      }
    }
  }

  const packages: SetupPayload['packages'] = []
  if (Array.isArray(input.packages)) {
    const seen = new Set<string>()
    for (const item of input.packages) {
      if (!item || typeof item !== 'object') {
        continue
      }
      const id = (item as { id?: unknown }).id
      if (typeof id !== 'string' || seen.has(id)) {
        continue
      }
      const catalogItem = getPackageById(id)
      if (!catalogItem) {
        continue
      }
      seen.add(id)
      packages.push(catalogItem)
    }
  }

  const rawSettings = input.settings && typeof input.settings === 'object' ? input.settings : {}
  const settings: Record<string, string> = {}
  if (typeof rawSettings.language === 'string' && validLanguageIds.has(rawSettings.language)) {
    settings.language = rawSettings.language
  }
  if (typeof rawSettings.region === 'string' && validRegionIds.has(rawSettings.region)) {
    settings.region = rawSettings.region
  }
  if (typeof rawSettings.timezone === 'string' && validTimezoneIds.has(rawSettings.timezone)) {
    settings.timezone = rawSettings.timezone
  }

  const payload: SetupPayload = { profiles, packages, settings }
  if (profiles.length === 0 && packages.length === 0 && Object.keys(settings).length === 0) {
    return null
  }

  return payload
}

export function loadSetupData(): SetupPayload | null {
  if (typeof window === 'undefined') {
    return null
  }

  const raw = window.localStorage.getItem(SETUP_DATA_STORAGE_KEY)
  if (!raw) {
    return null
  }

  try {
    return sanitizeSetupPayload(JSON.parse(raw) as Partial<SetupPayload>)
  } catch {
    return null
  }
}
