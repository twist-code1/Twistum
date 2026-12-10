export const PACKAGES_STORAGE_KEY = 'twistum-packages'

export type SelectedPackages = {
  packages: string[]
}

export function buildPackagesData(selected: string[]): SelectedPackages {
  return {
    packages: selected,
  }
}

export function persistPackagesData(selected: string[]) {
  const payload = buildPackagesData(selected)
  const json = JSON.stringify(payload, null, 2)

  if (typeof window !== 'undefined') {
    window.localStorage.setItem(PACKAGES_STORAGE_KEY, json)

    const bridge = (window as Window & { electronAPI?: { savePackagesJson?: (data: string) => void } }).electronAPI
    bridge?.savePackagesJson?.(json)
  }

  return payload
}
