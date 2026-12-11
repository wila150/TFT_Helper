import { useEffect, useMemo, useState, type ReactNode } from 'react';
import { Lock, Search, X } from 'lucide-react';
import { boardChampions, completedItems } from '../../data';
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

export function ChampionPicker({ onPick, onClose, title = '選擇英雄' }: { onPick: (id: string) => void; onClose: () => void; title?: string }) {
  const [q, setQ] = useState('');
  const [cost, setCost] = useState(0);
  const list = useMemo(
    () =>
      boardChampions.filter(
        (c) => (!cost || c.cost === cost) && (!q || c.name.includes(q) || c.traits.some((t) => t.includes(q))),
      ),
    [q, cost],
  );
  return (
    <Modal title={title} onClose={onClose} wide>
      <div className="sticky -top-3 z-10 -mx-3 -mt-3 mb-3 space-y-2 bg-ink-850 px-3 pt-3 pb-2">
        <label className="flex h-11 items-center gap-2 rounded-xl bg-ink-800 px-3 ring-1 ring-ink-600 focus-within:ring-accent">
          <Search size={18} className="text-slate-500" />
          <input
            value={q}
            onChange={(e) => setQ(e.target.value)}
            placeholder="搜尋英雄或羈絆…"
            className="h-full w-full bg-transparent text-sm text-white outline-none placeholder:text-slate-500"
          />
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
      </div>
      <div className="grid grid-cols-[repeat(auto-fill,minmax(68px,1fr))] gap-2">
        {list.map((c) => (
          <button
            key={c.id}
            type="button"
            onClick={() => onPick(c.id)}
            className="animate-pop flex flex-col items-center gap-1 rounded-xl p-1.5 hover:bg-ink-700"
            title={c.traits.join(' / ')}
          >
            <div className="relative">
              <ChampionAvatar id={c.id} size={52} title={false} />
              {c.unlock && (
                <span className="absolute -right-1 -bottom-1 rounded-full bg-ink-900 p-0.5 text-amber-300 ring-1 ring-amber-400/60" title={c.unlock.join('\n')}>
                  <Lock size={10} />
                </span>
              )}
            </div>
            <span className="w-full truncate text-center text-[11px] text-slate-300">{c.name}</span>
          </button>
        ))}
        {!list.length && <p className="col-span-full py-8 text-center text-sm text-slate-500">找不到符合的英雄</p>}
      </div>
    </Modal>
  );
}

export function ItemPicker({ onPick, onClose }: { onPick: (id: string) => void; onClose: () => void }) {
  const [tab, setTab] = useState<'core' | 'emblem'>('core');
  const [q, setQ] = useState('');
  const list = completedItems.filter((i) => (tab === 'emblem' ? i.isEmblem : !i.isEmblem) && (!q || i.name.includes(q)));
  return (
    <Modal title="選擇裝備" onClose={onClose}>
      <div className="mb-3 flex gap-2">
        {(['core', 'emblem'] as const).map((t) => (
          <button
            key={t}
            type="button"
            onClick={() => setTab(t)}
            className={`h-10 flex-1 rounded-lg text-sm font-semibold ${tab === t ? 'bg-accent text-ink-900' : 'bg-ink-800 text-slate-300'}`}
          >
            {t === 'core' ? '成裝' : '紋章'}
          </button>
        ))}
        <input
          value={q}
          onChange={(e) => setQ(e.target.value)}
          placeholder="搜尋"
          className="h-10 w-28 rounded-lg bg-ink-800 px-3 text-sm text-white outline-none ring-1 ring-ink-600 focus:ring-accent"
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
