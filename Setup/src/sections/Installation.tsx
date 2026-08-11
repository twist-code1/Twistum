import { useEffect, useState } from 'react';
import Button from '../components/Button';
import type { SetupPayload } from '../data/setupPayload';
import styles from './Installation.module.css';

type Props = {
  payload: SetupPayload;
  onBack: () => void;
  onNext: () => void;
};

const estimateLocalInstallSize = (packages: SetupPayload['packages']) => {
  const fallbackWeights: Record<string, number> = {
    apt: 35,
    repository: 180,
    flatpak: 480,
    appimage: 260,
  };

  const packageSizeHints: Record<string, number> = {
    git: 35,
    gh: 20,
    python3: 80,
    nodejs: 140,
    golang: 250,
    'default-jdk': 320,
    'build-essential': 25,
    docker: 180,
    'docker.io': 180,
    postgresql: 130,
    'redis-server': 18,
    sqlite3: 12,
    neovim: 35,
    vim: 20,
    wine: 260,
    gamemode: 10,
    mangohud: 12,
  };

  return packages.reduce((total, item) => {
    const sourceWeight = fallbackWeights[item.source] ?? 160;
    const knownWeight = packageSizeHints[item.package] ?? packageSizeHints[item.name.toLowerCase()] ?? sourceWeight;
    return total + knownWeight;
  }, 0);
};

export default function Installation({ payload, onBack, onNext }: Props) {
  const [logs, setLogs] = useState<string[]>([]);
  const [isInstalling, setIsInstalling] = useState(false);
  const [estimatedSize, setEstimatedSize] = useState('Calculating...');
  const [progress, setProgress] = useState(0);
  const [currentPackage, setCurrentPackage] = useState('Waiting for package list');

  const installQueue = payload.packages.map((item) => item.name || item.package || 'package');

  useEffect(() => {
    const loadEstimate = async () => {
      const electronAPI = (window as Window & {
        electronAPI?: {
          estimateInstallSize?: (payload: SetupPayload) => Promise<number>;
        };
      }).electronAPI;

      if (electronAPI?.estimateInstallSize) {
        const size = await electronAPI.estimateInstallSize(payload);
        setEstimatedSize(`${size.toFixed(1)} MB`);
        return;
      }

      const fallbackSize = estimateLocalInstallSize(payload.packages);
      setEstimatedSize(`${fallbackSize.toFixed(1)} MB`);
    };

    void loadEstimate();
  }, [payload]);

  useEffect(() => {
    if (!isInstalling) {
      setProgress(0);
      setCurrentPackage('Waiting for package list');
      return;
    }

    const queue = installQueue.length > 0 ? installQueue : ['Preparing installation'];
    let index = 0;

    setCurrentPackage(queue[0]);

    const timer = window.setInterval(() => {
      index += 1;
      const nextProgress = Math.min(100, Math.round((index / Math.max(queue.length, 1)) * 100));
      setProgress(nextProgress);
      setCurrentPackage(queue[Math.min(index, queue.length - 1)] ?? queue[queue.length - 1]);

      if (index >= queue.length) {
        window.clearInterval(timer);
      }
    }, 700);

    return () => window.clearInterval(timer);
  }, [installQueue, isInstalling]);

  const simulateInstallation = () => {
    const stages = [
      'Preparing installation...\n',
      'Resolving package dependencies...\n',
      'Configuring system files...\n',
      'Installation completed successfully.\n',
    ];

    let index = 0;

    setLogs([]);

    const tick = () => {
      if (index >= stages.length) {
        setIsInstalling(false);
        onNext();
        return;
      }

      setLogs((prev) => [...prev, stages[index]]);
      index += 1;
      window.setTimeout(tick, 500);
    };

    tick();
  };

  const startInstallation = () => {
    setIsInstalling(true);

    const electronAPI = (window as Window & {
      electronAPI?: {
        installPackages: (payload: SetupPayload) => void;
        onInstallLog: (callback: (log: string) => void) => void;
      };
    }).electronAPI;

    if (electronAPI) {
      electronAPI.installPackages(payload);

      electronAPI.onInstallLog((log: string) => {
        const nextLog = log.trimEnd();
        setLogs((prev) => [...prev, `${nextLog}\n`]);

        if (nextLog.includes('Authorization mode:')) {
          setCurrentPackage('Checking administrator rights');
        }

        if (nextLog.includes('Installation completed successfully')) {
          setCurrentPackage('Finalizing setup');
          setProgress(100);
          setIsInstalling(false);
          onNext();
        }
      });
    } else {
      simulateInstallation();
    }
  };

  return (
    <main className={styles.shell}>
      <section className={styles.card}>
        <p className={styles.eyebrow}>TWISTUM</p>
        <h1>Installation</h1>
        <p className={styles.description}>
          Ready to install {payload.packages.length} components for {payload.profiles.join(', ')}.
        </p>

        <div className={styles.memoryBlock}>
          <span className={styles.memoryLabel}>Free memory required</span>
          <strong>{estimatedSize}</strong>
        </div>

        <div className={styles.loaderBlock} aria-live="polite">
          <div className={styles.loaderHeader}>
            <span>Loading files</span>
            <span>{progress}%</span>
          </div>
          <div className={styles.progressBar}>
            <div className={styles.progressFill} style={{ width: `${progress}%` }} />
          </div>
          <div className={styles.progressLine}>{currentPackage}</div>
        </div>

        {/* Терминал для логов */}
        <div className={styles.terminal}>
          <pre>{logs.join('') || 'Click "Start Installation" to begin...'}</pre>
        </div>

        <div className={styles.footer}>
          {!isInstalling && <Button onClick={onBack}>Back</Button>}
          <Button onClick={startInstallation} disabled={isInstalling}>
            {isInstalling ? 'Installing...' : 'Start Installation'}
          </Button>
        </div>
      </section>
    </main>
  );
}