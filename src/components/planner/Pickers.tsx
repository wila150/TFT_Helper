import { useEffect, useMemo, useState, type ReactNode } from 'react';
import { Lock, Search, X } from 'lucide-react';
import { boardChampions, completedItems, componentItems, traitByName } from '../../data';
import type { Champion } from '../../types';
import { ChampionAvatar, ItemIcon } from '../icons';

/** 手機為底部抽屜、桌機為置中對話框 */
export function Modal({ title, onClose, children, wide }: { title: string; onClose: () => void; children: ReactNode; wide?: boolean }) {
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && onClose();
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [onClose]);
  return (
    <div className="fixed inset-0 z-[60] flex items-end justify-center bg-black/60 sm:items-center sm:p-6" onClick={onClose}>
      <div
        onClick={(e) => e.stopPropagation()}
        className={`animate-slide-up pb-safe flex max-h-[88dvh] w-full flex-col rounded-t-2xl bg-ink-850 ring-1 ring-ink-600 sm:max-h-[80vh] sm:rounded-2xl ${
          wide ? 'sm:max-w-3xl' : 'sm:max-w-xl'
        }`}
      >
        <div className="flex h-12 shrink-0 items-center gap-2 border-b border-ink-700 px-4">
          <h2 className="flex-1 truncate font-bold text-white">{title}</h2>
          <button type="button" onClick={onClose} className="flex h-9 w-9 items-center justify-center rounded-lg bg-ink-700 hover:bg-ink-600" aria-label="關閉">
            <X size={18} />
          </button>
        </div>
        <div className="scrollbar-thin min-h-0 flex-1 overflow-y-auto p-3">{children}</div>
      </div>
    </div>
  );
}

const COST_LABEL = ['全部', '1', '2', '3', '4', '5'];

/** 有英雄的羈絆（依人數多到少） */
const TRAIT_LIST = (() => {
  const count = new Map<string, number>();
  for (const c of boardChampions) for (const t of c.traits) count.set(t, (count.get(t) ?? 0) + 1);
  return [...count.entries()].sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0], 'zh-Hant')).map(([name, n]) => ({ name, n, icon: traitByName.get(name)?.icon }));
})();

function ChampTile({ c, onPick, highlightTrait }: { c: Champion; onPick: (id: string) => void; highlightTrait: string }) {
  return (
    <button
      type="button"
      onClick={() => onPick(c.id)}
      className="animate-pop flex flex-col items-center gap-0.5 rounded-xl p-1.5 hover:bg-ink-700"
    >
      <div className="relative">
        <ChampionAvatar id={c.id} size={52} title={false} />
        {c.unlock && (
          <span className="absolute -right-1 -bottom-1 rounded-full bg-ink-900 p-0.5 text-amber-300 ring-1 ring-amber-400/60" title={c.unlock.join('\n')}>
            <Lock size={10} />
          </span>
        )}
      </div>
      <span className="w-full truncate text-center text-[11px] text-slate-200">{c.name}</span>
      <span className="w-full truncate text-center text-[10px] leading-tight text-slate-500">
        {c.traits.map((t, i) => (
          <span key={t} className={t === highlightTrait ? 'text-accent' : ''}>
            {i ? '·' : ''}
            {t}
          </span>
        ))}
      </span>
    </button>
  );
}

export function ChampionPicker({ onPick, onClose, title = '選擇英雄' }: { onPick: (id: string) => void; onClose: () => void; title?: string }) {
  const [q, setQ] = useState('');
  const [cost, setCost] = useState(0);
  const [trait, setTrait] = useState('');
  const list = useMemo(
    () =>
      boardChampions.filter(
        (c) => (!cost || c.cost === cost) && (!trait || c.traits.includes(trait)) && (!q || c.name.includes(q) || c.traits.some((t) => t.includes(q))),
      ),
    [q, cost, trait],
  );
  // 「全部」時依費用分段
  const groups = cost ? [{ cost, items: list }] : [1, 2, 3, 4, 5].map((n) => ({ cost: n, items: list.filter((c) => c.cost === n) })).filter((g) => g.items.length);

  return (
    <Modal title={title} onClose={onClose} wide>
      <div className="sticky -top-3 z-10 -mx-3 -mt-3 mb-2 space-y-2 bg-ink-850 px-3 pt-3 pb-2 shadow-[0_6px_12px_-6px_rgba(0,0,0,0.6)]">
        <label className="flex h-11 items-center gap-2 rounded-xl bg-ink-800 px-3 ring-1 ring-ink-600 focus-within:ring-accent">
          <Search size={18} className="text-slate-500" />
          <input
            value={q}
            onChange={(e) => setQ(e.target.value)}
            placeholder="搜尋英雄或羈絆…"
            className="h-full w-full bg-transparent text-sm text-white outline-none placeholder:text-slate-500"
          />
          {(q || trait || cost) ? (
            <button
              type="button"
              onClick={() => {
                setQ('');
                setTrait('');
                setCost(0);
              }}
              className="shrink-0 rounded-lg bg-ink-700 px-2 py-1 text-xs text-slate-300"
            >
              清除篩選
            </button>
          ) : null}
        </label>
        <div className="flex gap-1.5">
          {COST_LABEL.map((l, i) => (
            <button
              key={l}
              type="button"
              onClick={() => setCost(i)}
              className={`h-9 flex-1 rounded-lg text-sm font-semibold ${cost === i ? 'bg-accent text-ink-900' : 'bg-ink-800 text-slate-300'}`}
            >
              {i ? `${l} 費` : l}
            </button>
          ))}
        </div>
        <div className="scrollbar-thin -mx-3 flex gap-1.5 overflow-x-auto px-3 pb-1" role="listbox" aria-label="依羈絆篩選">
          {TRAIT_LIST.map((t) => (
            <button
              key={t.name}
              type="button"
              role="option"
              aria-selected={trait === t.name}
              onClick={() => setTrait(trait === t.name ? '' : t.name)}
              className={`inline-flex h-9 shrink-0 items-center gap-1.5 rounded-lg px-2.5 text-xs font-semibold whitespace-nowrap ${
                trait === t.name ? 'bg-accent-2 text-white' : 'bg-ink-800 text-slate-300 hover:bg-ink-700'
              }`}
            >
              {t.icon && <img src={t.icon} alt="" className="h-4 w-4" />}
              {t.name}
              <span className="opacity-60">{t.n}</span>
            </button>
          ))}
        </div>
      </div>
      {groups.map((g) => (
        <section key={g.cost} className="mb-3">
          {!cost && (
            <h3 className="mb-1 flex items-center gap-2 px-1 text-xs font-bold text-slate-400">
              <span className={`h-2.5 w-2.5 rounded-full bg-cost-${g.cost}`} />
              {g.cost} 費
              <span className="font-normal text-slate-600">{g.items.length}</span>
            </h3>
          )}
          <div className="grid grid-cols-[repeat(auto-fill,minmax(72px,1fr))] gap-1.5">
            {g.items.map((c) => (
              <ChampTile key={c.id} c={c} onPick={onPick} highlightTrait={trait} />
            ))}
          </div>
        </section>
      ))}
      {!list.length && <p className="py-8 text-center text-sm text-slate-500">找不到符合的英雄</p>}
    </Modal>
  );
}

export function ItemPicker({ onPick, onClose }: { onPick: (id: string) => void; onClose: () => void }) {
  const [tab, setTab] = useState<'core' | 'emblem' | 'component'>('core');
  const [q, setQ] = useState('');
  const source = tab === 'component' ? componentItems : completedItems.filter((i) => (tab === 'emblem' ? i.isEmblem : !i.isEmblem));
  const list = source.filter((i) => !q || i.name.includes(q));
  return (
    <Modal title="選擇裝備" onClose={onClose}>
      <div className="mb-3 flex gap-2">
        {(['core', 'emblem', 'component'] as const).map((t) => (
          <button
            key={t}
            type="button"
            onClick={() => setTab(t)}
            className={`h-10 flex-1 rounded-lg text-sm font-semibold ${tab === t ? 'bg-accent text-ink-900' : 'bg-ink-800 text-slate-300'}`}
          >
            {t === 'core' ? '成裝' : t === 'emblem' ? '徽章' : '散件'}
          </button>
        ))}
        <input
          value={q}
          onChange={(e) => setQ(e.target.value)}
          placeholder="搜尋"
          className="h-10 w-24 rounded-lg bg-ink-800 px-3 text-sm text-white outline-none ring-1 ring-ink-600 focus:ring-accent"
        />
      </div>
      <div className="grid grid-cols-[repeat(auto-fill,minmax(64px,1fr))] gap-2">
        {list.map((i) => (
          <button key={i.id} type="button" onClick={() => onPick(i.id)} className="animate-pop flex flex-col items-center gap-1 rounded-xl p-1.5 hover:bg-ink-700" title={i.desc}>
            <ItemIcon id={i.id} size={44} />
            <span className="w-full truncate text-center text-[11px] text-slate-300">{i.name}</span>
          </button>
        ))}
      </div>
    </Modal>
  );
}
