import { useEffect, useRef } from 'react';
import { create } from 'zustand';
import { componentItems } from '../data';
import { useTftStore } from '../store/useTftStore';

/**
 * 鍵盤快捷鍵（電腦版）：1–9、0 = 對應散件 +1（0 = 第 10 個：平底鍋）、Shift+數字 = −1、Delete / Backspace = 清空。
 * 焦點在輸入框時不作用。
 */
export function useComponentHotkeys(enabled: boolean) {
  useEffect(() => {
    if (!enabled) return;
    const onKey = (e: KeyboardEvent) => {
      const t = e.target as HTMLElement | null;
      if (t && (t.tagName === 'INPUT' || t.tagName === 'TEXTAREA' || t.tagName === 'SELECT' || t.isContentEditable)) return;
      if (e.ctrlKey || e.metaKey || e.altKey) return;
      const s = useTftStore.getState();
      if (e.key === 'Delete' || e.key === 'Backspace') {
        s.clearComponents();
        e.preventDefault();
        return;
      }
      const m = e.code.match(/^(?:Digit|Numpad)(\d)$/);
      if (!m) return;
      const n = Number(m[1]);
      const it = componentItems[n === 0 ? 9 : n - 1];
      if (!it) return;
      if (e.shiftKey) s.removeComponent(it.id);
      else s.addComponent(it.id);
      e.preventDefault();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [enabled]);
}

/** 螢幕常亮（Screen Wake Lock API）；切回頁面時自動重新取得 */
export function useWakeLock(enabled: boolean) {
  const lockRef = useRef<WakeLockSentinel | null>(null);
  useEffect(() => {
    if (!enabled || !('wakeLock' in navigator)) return;
    let cancelled = false;
    const acquire = async () => {
      try {
        if (document.visibilityState === 'visible' && !cancelled) lockRef.current = await navigator.wakeLock.request('screen');
      } catch {
        /* 省電模式等情況會被拒絕，忽略 */
      }
    };
    acquire();
    const onVis = () => document.visibilityState === 'visible' && acquire();
    document.addEventListener('visibilitychange', onVis);
    return () => {
      cancelled = true;
      document.removeEventListener('visibilitychange', onVis);
      lockRef.current?.release().catch(() => {});
      lockRef.current = null;
    };
  }, [enabled]);
}

export const wakeLockSupported = () => typeof navigator !== 'undefined' && 'wakeLock' in navigator;

/** 主畫面捷徑：?tab=pinned | craft | comps | plan | odds | review */
export function useLaunchParams() {
  useEffect(() => {
    const p = new URLSearchParams(location.search);
    const tab = p.get('tab');
    if (!tab) return;
    const s = useTftStore.getState();
    if (tab === 'odds' || tab === 'unlock') {
      s.setPlanView(tab);
      s.setMobileTab('plan');
      s.setDesktopMode('plan');
    } else if (tab === 'plan' || tab === 'review') {
      s.setMobileTab(tab);
      s.setDesktopMode(tab);
    } else if (tab === 'pinned' || tab === 'craft' || tab === 'comps') {
      s.setMobileTab(tab);
      s.setDesktopMode('quick');
    }
    history.replaceState(null, '', location.pathname);
  }, []);
}

// ───────────────────────── 置頂小視窗（Document Picture-in-Picture）─────────────────────────
interface DocumentPictureInPicture {
  requestWindow(opts?: { width?: number; height?: number; disallowReturnToOpener?: boolean }): Promise<Window>;
  window: Window | null;
}
declare global {
  interface Window {
    documentPictureInPicture?: DocumentPictureInPicture;
  }
}

export const pipSupported = () => typeof window !== 'undefined' && 'documentPictureInPicture' in window;

export const usePipStore = create<{ pip: Window | null; setPip: (w: Window | null) => void }>((set) => ({
  pip: null,
  setPip: (pip) => set({ pip }),
}));

/** 開一個永遠置頂的小視窗（內容由 <PipPortal /> 以 createPortal 渲染） */
export async function openPip() {
  const { pip, setPip } = usePipStore.getState();
  if (!window.documentPictureInPicture) return;
  if (pip) {
    pip.focus();
    return;
  }
  const w = await window.documentPictureInPicture.requestWindow({ width: 380, height: 330 });
  for (const sheet of Array.from(document.styleSheets)) {
    try {
      const css = Array.from(sheet.cssRules)
        .map((r) => r.cssText)
        .join('\n');
      const style = w.document.createElement('style');
      style.textContent = css;
      w.document.head.appendChild(style);
    } catch {
      if (sheet.href) {
        const link = w.document.createElement('link');
        link.rel = 'stylesheet';
        link.href = sheet.href;
        w.document.head.appendChild(link);
      }
    }
  }
  w.document.title = '本局釘選';
  w.document.documentElement.className = 'dark';
  w.document.body.className = 'bg-ink-900 text-slate-200';
  w.addEventListener('pagehide', () => setPip(null));
  setPip(w);
}

export function closePip() {
  usePipStore.getState().pip?.close();
}
