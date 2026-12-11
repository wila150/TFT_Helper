import { useEffect } from 'react';
import { DatabaseZap } from 'lucide-react';
import { findComp, hasData } from './data';
import './store/useCustomCompStore';
import { useLayoutMode } from './hooks/useTft';
import { useTftStore } from './store/useTftStore';
import { DesktopLayout, LandscapeLayout, MobileLayout } from './components/Layouts';
import { PipPortal } from './components/Pinned';
import { Tour } from './components/Tour';
import { EndGameHost } from './components/MatchLog';
import { tourSeen, useTourStore } from './store/useTourStore';
import { useComponentHotkeys, useLaunchParams, useWakeLock } from './hooks/useBattleHelpers';

function NoData() {
  return (
    <div className="flex h-full flex-col items-center justify-center gap-3 p-6 text-center text-slate-400">
      <DatabaseZap size={44} className="text-accent" />
      <h1 className="text-xl font-bold text-white">尚未同步賽季資料</h1>
      <p className="max-w-sm text-sm">
        請先執行 <code className="rounded bg-ink-700 px-1.5 py-0.5 text-accent">npm run sync</code>
        ，或在 GitHub Actions 手動觸發「Sync TFT data」工作流程。
      </p>
    </div>
  );
}

export default function App() {
  const mode = useLayoutMode();
  const keepAwake = useTftStore((s) => s.keepAwake);
  useLaunchParams();
  useComponentHotkeys(mode === 'desktop');
  useWakeLock(keepAwake);
  useEffect(() => {
    if (hasData && !tourSeen() && !new URLSearchParams(location.search).has('tab')) {
      const t = setTimeout(() => useTourStore.getState().start(), 600);
      return () => clearTimeout(t);
    }
  }, []);
  const pinnedCompId = useTftStore((s) => s.pinnedCompId);
  const unpin = useTftStore((s) => s.unpin);
  const setOpen = useTftStore((s) => s.setOpenCompId);

  // 資料更新後若釘選的陣容已不存在且沒有快照，才解除
  const snap = useTftStore((s) => s.pinnedSnapshot);
  useEffect(() => {
    if (pinnedCompId && !findComp(pinnedCompId) && !snap) unpin();
  }, [pinnedCompId, snap, unpin]);

  // 切換雙端版面時收起展開中的卡片 / 抽屜
  useEffect(() => setOpen(null), [mode, setOpen]);

  if (!hasData) return <NoData />;
  return (
    <>
      {mode === 'desktop' ? <DesktopLayout /> : mode === 'landscape' ? <LandscapeLayout /> : <MobileLayout />}
      <PipPortal />
      <Tour />
      <EndGameHost />
    </>
  );
}
