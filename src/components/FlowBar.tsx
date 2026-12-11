import { Check, Flag, Hammer, LayoutGrid, Pin } from 'lucide-react';
import { usePinnedComp, useCraftable, useIsDesktop } from '../hooks/useTft';
import { useTftStore, type MobileTab } from '../store/useTftStore';
import { usePlannerStore } from '../store/usePlannerStore';

/**
 * 對局流程條：① 選陣容 → ② 點散件 → ③ 看站位 / 記錄場上 → ④ 結束這局
 * 會依目前狀態亮出「下一步」，點一下就跳到對應頁面。
 */
export function FlowBar({ onEndGame }: { onEndGame?: () => void }) {
  const pinned = usePinnedComp();
  const comps = useTftStore((s) => s.selectedComponents.length);
  const craft = useCraftable().length;
  const onBoard = usePlannerStore((s) => s.board.length);
  const tab = useTftStore((s) => s.mobileTab);
  const setTab = useTftStore((s) => s.setMobileTab);
  const desktop = useIsDesktop();

  const steps: { key: MobileTab | 'end'; label: string; sub: string; done: boolean; icon: typeof Pin }[] = [
    { key: 'comps', label: '選陣容', sub: pinned ? pinned.name : '按圖釘釘選', done: !!pinned, icon: LayoutGrid },
    { key: 'craft', label: '點散件', sub: comps ? `${comps} 件 · 可合 ${craft}` : '拿到就點', done: comps > 0, icon: Hammer },
    { key: 'pinned', label: '看站位', sub: onBoard ? `場上 ${onBoard} 隻` : '記錄場上英雄', done: onBoard > 0, icon: Pin },
    { key: 'end', label: '結束這局', sub: '選名次存戰績', done: false, icon: Flag },
  ];
  const nextIdx = steps.findIndex((s) => !s.done);

  return (
    <nav className="mb-3 grid grid-cols-4 gap-1 rounded-2xl bg-ink-850 p-1 ring-1 ring-ink-700 short:mb-2" aria-label="對局流程">
      {steps.map((s, i) => {
        const active = !desktop && s.key === tab;
        const isNext = i === nextIdx;
        const Icon = s.done ? Check : s.icon;
        return (
          <button
            key={s.key}
            type="button"
            onClick={() => (s.key === 'end' ? onEndGame?.() : desktop ? undefined : setTab(s.key))}
            className={`relative flex min-w-0 flex-col items-center gap-0.5 rounded-xl px-1 py-1.5 text-center transition short:py-1 ${
              active ? 'bg-ink-700' : 'hover:bg-ink-800'
            } ${isNext ? 'ring-1 ring-accent' : ''}`}
          >
            <span
              className={`flex h-6 w-6 items-center justify-center rounded-full text-[11px] font-black ${
                s.done ? 'bg-emerald-400 text-ink-900' : isNext ? 'bg-accent text-ink-900' : 'bg-ink-700 text-slate-400'
              }`}
            >
              {s.done ? <Icon size={14} /> : i + 1}
            </span>
            <span className={`text-[11px] font-semibold ${isNext ? 'text-accent' : 'text-slate-200'}`}>{s.label}</span>
            <span className="w-full truncate text-[10px] text-slate-500 short:hidden">{s.sub}</span>
            {isNext && <span className="absolute -top-1.5 rounded bg-accent px-1 text-[9px] font-bold text-ink-900">下一步</span>}
          </button>
        );
      })}
    </nav>
  );
}
