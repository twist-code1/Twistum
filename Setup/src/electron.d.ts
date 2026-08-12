declare global {
  interface Window {
    electronAPI?: {
      installPackages: (payload: unknown) => void;
      onInstallLog: (callback: (log: string) => void) => () => void;
      savePackagesJson?: (data: string) => void;
      estimateInstallSize?: (payload: unknown) => Promise<number>;
    };
  }
}

export {};
