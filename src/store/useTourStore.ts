import { create } from 'zustand';

const DONE_KEY = 'tft-tour-done-v1';

interface TourState {
  active: boolean;
  step: number;
  /** 開始教學前的使用者資料（結束時還原） */
  backup: { tft: string | null; planner: string | null } | null;
  start: () => void;
  go: (step: number) => void;
  finish: (keepDemoData: boolean) => void;
}

export const tourSeen = () => {
  try {
    return localStorage.getItem(DONE_KEY) === '1';
  } catch {
    return true;
  }
};

export const useTourStore = create<TourState>((set, get) => ({
  active: false,
  step: 0,
  backup: null,
  start: () => {
    let backup: TourState['backup'] = null;
    try {
      backup = { tft: localStorage.getItem('tft-helper-v1'), planner: localStorage.getItem('tft-planner-v1') };
    } catch {
      /* ignore */
    }
    set({ active: true, step: 0, backup });
  },
  go: (step) => set({ step }),
  finish: (keepDemoData) => {
    const { backup } = get();
    try {
      localStorage.setItem(DONE_KEY, '1');
    } catch {
      /* ignore */
    }
    set({ active: false, step: 0, backup: null });
    if (!keepDemoData && backup) {
      try {
        if (backup.tft) localStorage.setItem('tft-helper-v1', backup.tft);
        else localStorage.removeItem('tft-helper-v1');
        if (backup.planner) localStorage.setItem('tft-planner-v1', backup.planner);
        else localStorage.removeItem('tft-planner-v1');
      } catch {
        /* ignore */
      }
      location.reload();
    }
  },
}));

// ── 加入主畫面（Android / 電腦 Chrome、Edge 的安裝提示）──
interface BeforeInstallPromptEvent extends Event {
  prompt: () => Promise<void>;
  userChoice: Promise<{ outcome: 'accepted' | 'dismissed' }>;
}
let deferredPrompt: BeforeInstallPromptEvent | null = null;
export function captureInstallPrompt() {
  window.addEventListener('beforeinstallprompt', (e) => {
    e.preventDefault();
    deferredPrompt = e as BeforeInstallPromptEvent;
  });
}
export const canPromptInstall = () => deferredPrompt != null;
export async function promptInstall(): Promise<boolean> {
  if (!deferredPrompt) return false;
  await deferredPrompt.prompt();
  const r = await deferredPrompt.userChoice;
  deferredPrompt = null;
  return r.outcome === 'accepted';
}
export const isStandalone = () =>
  window.matchMedia('(display-mode: standalone)').matches || (navigator as Navigator & { standalone?: boolean }).standalone === true;
export const isIOS = () => /iPhone|iPad|iPod/.test(navigator.userAgent) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
