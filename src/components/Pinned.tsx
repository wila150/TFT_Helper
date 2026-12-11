import { useState } from 'react';
import { createPortal } from 'react-dom';
import { ChevronDown, ChevronUp, PictureInPicture2, Pin, Sun, X } from 'lucide-react';
import type { Comp } from '../types';
import { championById, itemById } from '../data';
import { useComponentCounts, usePinnedComp } from '../hooks/useTft';
import { closePip, openPip, pipSupported, usePipStore, wakeLockSupported } from '../hooks/useBattleHelpers';
import { HexBoard } from './HexBoard';
import { LivePanel } from './LivePanel';
import { EndGameButton } from './MatchLog';
import { carryOf } from '../utils/itemMatcher';
import { useTftStore } from '../store/useTftStore';
import { ChampionAvatar, ItemIcon, TierBadge } from './icons';
import { CompDetail, CompMeta } from './CompDetail';

/** 電腦版：右欄最上方固定的本局釘選橫幅 */
export function PinnedBanner({ comp }: { comp: Comp | null }) {
  const [open, setOpen] = useState(true);
  const unpin = useTftStore((s) => s.unpin);
  if (!comp) {
    return (
      <div className="flex items-center gap-2 rounded-2xl border border-dashed border-ink-600 px-4 py-3 text-sm text-slate-500">
        <Pin size={16} /> 尚未釘選本局陣容，點擊下方卡片的圖釘即可釘選。
      </div>
    );
  }
  const carry = carryOf(comp);
  return (
    <div className="rounded-2xl bg-linear-to-r from-amber-500/15 via-ink-800 to-ink-800 ring-1 ring-gold/50">
      <div className="flex items-center gap-3 p-3">
        <Pin size={18} className="shrink-0 text-gold" />
        <TierBadge custom={comp.custom} tier={comp.tier} />
        <div className="min-w-0 flex-1">
          <div className="truncate font-bold text-white">本局：{comp.name}</div>
          <CompMeta comp={comp} />
        </div>
        {carry && (
          <div className="hidden items-center gap-1.5 xl:flex">
            <ChampionAvatar id={carry.id} size={40} highlight="carry" />
            {carry.items.map((id, i) => (
              <ItemIcon key={i} id={id} size={30} />
            ))}
          </div>
        )}
        <EndGameButton />
        <PipButton />
        <button type="button" onClick={() => setOpen(!open)} className="rounded-lg bg-ink-700 p-2 hover:bg-ink-600" title={open ? '收合' : '展開'}>
          {open ? <ChevronUp size={18} /> : <ChevronDown size={18} />}
        </button>
        <button type="button" onClick={unpin} className="rounded-lg bg-ink-700 p-2 hover:bg-rose-600" title="取消釘選">
          <X size={18} />
        </button>
      </div>
      {open && (
        <div className="scrollbar-thin max-h-[70vh] overflow-y-auto border-t border-gold/20 p-4">
          <div className="grid items-start gap-4 xl:[grid-template-columns:minmax(0,1.1fr)_minmax(0,1fr)]">
            <CompDetail comp={comp} boardSize="md" />
            <LivePanel comp={comp} />
          </div>
        </div>
      )}
    </div>
  );
}

/** 手機版：畫面最上方可收合的迷你狀態條 */
export function MobileTopBar({ comp }: { comp: Comp }) {
  const collapsed = useTftStore((s) => s.topBarCollapsed);
  const setCollapsed = useTftStore((s) => s.setTopBarCollapsed);
  const setTab = useTftStore((s) => s.setMobileTab);
  const carry = carryOf(comp);

  if (collapsed) {
    return (
      <button
        type="button"
        onClick={() => setCollapsed(false)}
        className="pt-safe fixed top-0 right-3 z-40 flex items-center gap-1 rounded-b-xl bg-ink-800/95 px-3 py-1.5 text-xs text-gold shadow-lg ring-1 ring-gold/40 backdrop-blur"
      >
        <Pin size={12} /> {carry ? championById.get(carry.id)?.name : '本局'} <ChevronDown size={14} />
      </button>
    );
  }
  return (
    <div className="pt-safe fixed inset-x-0 top-0 z-40 border-b border-gold/30 bg-ink-900/95 shadow-lg backdrop-blur">
      <div className="flex h-14 items-center gap-2 px-3">
        <button type="button" onClick={() => setTab('pinned')} className="flex min-w-0 flex-1 items-center gap-2 text-left">
          {carry && <ChampionAvatar id={carry.id} size={40} highlight="carry" title={false} />}
          <div className="flex gap-1">{carry?.items.map((id, i) => <ItemIcon key={i} id={id} size={30} />)}</div>
          <span className="min-w-0 truncate text-xs text-slate-400">{comp.name}</span>
        </button>
        <button type="button" onClick={() => setCollapsed(true)} className="rounded-lg p-2 text-slate-400 active:bg-ink-700" aria-label="收合">
          <ChevronUp size={20} />
        </button>
      </div>
    </div>
  );
}

// ───────────────────────── 對戰中便利工具 ─────────────────────────
/** 置頂小視窗內容：主C、三神裝、棋盤 */
export function PinnedMini({ comp }: { comp: Comp | null }) {
  const counts = useComponentCounts();
  if (!comp) {
    return <div className="flex h-screen items-center justify-center p-4 text-center text-sm text-slate-400">尚未釘選本局陣容，回主視窗挑一套陣容並釘選。</div>;
  }
  const carriers = comp.champions.filter((u) => u.role && u.items.length);
  return (
    <div className="space-y-2 p-2">
      <div className="flex items-center gap-2">
        <TierBadge custom={comp.custom} tier={comp.tier} size="sm" />
        <span className="truncate text-sm font-bold text-white">{comp.name}</span>
      </div>
      <HexBoard comp={comp} size="sm" />
      <div className="space-y-1">
        {carriers.map((u) => (
          <div key={u.id} className="flex items-center gap-1.5">
            <ChampionAvatar id={u.id} size={26} highlight={u.role} title={false} />
            {u.items.map((id, i) => {
              const it = itemById.get(id);
              const ok = it?.composition.length === 2 && (it.composition[0] === it.composition[1] ? (counts[it.composition[0]] ?? 0) >= 2 : it.composition.every((c) => counts[c]));
              return <ItemIcon key={i} id={id} size={24} className={ok ? 'rounded-md ring-2 ring-emerald-400' : ''} />;
            })}
          </div>
        ))}
      </div>
    </div>
  );
}

/** 把 PinnedMini 渲染進置頂小視窗 */
export function PipPortal() {
  const pip = usePipStore((s) => s.pip);
  const comp = usePinnedComp();
  if (!pip) return null;
  return createPortal(<PinnedMini comp={comp} />, pip.document.body);
}

export function PipButton({ className = '' }: { className?: string }) {
  const pip = usePipStore((s) => s.pip);
  if (!pipSupported()) return null;
  return (
    <button
      type="button"
      onClick={() => (pip ? closePip() : openPip())}
      className={`inline-flex h-10 items-center gap-1.5 rounded-lg px-3 text-sm font-semibold ${pip ? 'bg-accent text-ink-900' : 'bg-ink-700 text-slate-200 hover:bg-ink-600'} ${className}`}
      title="開一個永遠置頂的小視窗（遊戲請用無邊框視窗模式）"
    >
      <PictureInPicture2 size={16} />
      {pip ? '關閉小視窗' : '置頂小視窗'}
    </button>
  );
}

export function WakeLockButton() {
  const on = useTftStore((s) => s.keepAwake);
  const set = useTftStore((s) => s.setKeepAwake);
  if (!wakeLockSupported()) return null;
  return (
    <button
      type="button"
      onClick={() => set(!on)}
      aria-pressed={on}
      className={`inline-flex h-10 items-center gap-1.5 rounded-lg px-3 text-sm font-semibold ${on ? 'bg-amber-400 text-ink-900' : 'bg-ink-700 text-slate-200'}`}
      title="切在這個畫面時，螢幕不會自動關閉"
    >
      <Sun size={16} />
      {on ? '常亮中' : '螢幕常亮'}
    </button>
  );
}
