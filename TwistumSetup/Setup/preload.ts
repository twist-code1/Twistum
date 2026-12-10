import { contextBridge, ipcRenderer } from 'electron';

type InstallPayload = {
  packages?: Array<{ package?: string; name?: string }>;
};

contextBridge.exposeInMainWorld('electronAPI', {
  installPackages: (payload: InstallPayload) => {
    ipcRenderer.send('install-packages', payload);
  },
  onInstallLog: (callback: (log: string) => void) => {
    const listener = (_event: unknown, data: unknown) => callback(String(data ?? ''));
    ipcRenderer.on('install-log', listener);
    return () => {
      ipcRenderer.removeListener('install-log', listener);
    };
  },
  onInstallProgress: (callback: (progress: { index: number; total: number; percent: number; description?: string }) => void) => {
    const listener = (_event: unknown, data: unknown) => {
      try {
        callback((data as any) ?? { index: 0, total: 0, percent: 0 });
      } catch (e) {
        // ignore
      }
    };

    ipcRenderer.on('install-progress', listener);
    return () => ipcRenderer.removeListener('install-progress', listener);
  },
  onInstallStatus: (callback: (status: { state: 'waiting' | 'running' | 'success' | 'failed'; message?: string }) => void) => {
    const listener = (_event: unknown, data: unknown) => {
      try {
        callback((data as any) ?? { state: 'waiting' });
      } catch (e) {
        // ignore
      }
    };

    ipcRenderer.on('install-status', listener);
    return () => ipcRenderer.removeListener('install-status', listener);
  },
  savePackagesJson: (data: string) => {
    ipcRenderer.send('save-packages-json', data);
  },
  saveSetupData: (data: string) => {
    ipcRenderer.send('save-setup-data', data);
  },
  estimateInstallSize: async (payload: InstallPayload) => {
    return ipcRenderer.invoke('estimate-install-size', payload);
  },
  quitApp: () => {
    ipcRenderer.send('quit-app');
  },
});