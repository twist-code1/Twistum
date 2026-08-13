import type { SetupPayload } from '../data/setupPayload'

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
