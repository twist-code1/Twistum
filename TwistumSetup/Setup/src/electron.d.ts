declare global {
  interface Window {
    electronAPI?: {
      installPackages: (payload: unknown) => void;
      onInstallLog: (callback: (log: string) => void) => () => void;
      onInstallProgress?: (callback: (progress: { index: number; total: number; percent: number; description?: string }) => void) => () => void;
      onInstallStatus?: (callback: (status: { state: 'waiting' | 'running' | 'success' | 'failed'; message?: string }) => void) => () => void;
      savePackagesJson?: (data: string) => void;
      saveSetupData?: (data: string) => void;
      estimateInstallSize?: (payload: unknown) => Promise<number>;
      quitApp?: () => void;
    };
  }
}

export {};
