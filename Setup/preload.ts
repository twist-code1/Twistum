import { contextBridge, ipcRenderer } from 'electron';

type InstallPayload = {
  packages?: Array<{ package?: string; name?: string }>;
};

contextBridge.exposeInMainWorld('electronAPI', {
  installPackages: (payload: InstallPayload) => {
    ipcRenderer.send('install-packages', payload);
  },
  onInstallLog: (callback: (log: string) => void) => {
    ipcRenderer.on('install-log', (_event, data) => callback(String(data ?? '')));
  },
  savePackagesJson: (data: string) => {
    ipcRenderer.send('save-packages-json', data);
  },
  estimateInstallSize: async (payload: InstallPayload) => {
    return ipcRenderer.invoke('estimate-install-size', payload);
  },
});