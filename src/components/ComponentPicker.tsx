import { Minus, RotateCcw } from 'lucide-react';
import { componentItems } from '../data';
import { useComponentCounts } from '../hooks/useTft';
import { useTftStore } from '../store/useTftStore';

/** 基礎散件點擊器（5×2，含鍋鏟、平底鍋）：點擊 +1、右鍵或「−」-1 */
export function ComponentPicker({ big = false, hotkeys = false }: { big?: boolean; hotkeys?: boolean }) {
  const counts = useComponentCounts();
  const total = useTftStore((s) => s.selectedComponents.length);
  const add = useTftStore((s) => s.addComponent);
  const remove = useTftStore((s) => s.removeComponent);
  const clear = useTftStore((s) => s.clearComponents);

  return (
    <section>
      <div className="mb-2 flex items-center justify-between">
        <h2 className="text-sm font-bold tracking-wide text-slate-200">
          我的散件 <span className="ml-1 text-xs font-normal text-slate-400">共 {total} 件</span>
        </h2>
        <button
          type="button"
          onClick={clear}
          disabled={!total}
          className="inline-flex items-center gap-1 rounded-lg bg-ink-700 px-3 py-1.5 text-xs font-semibold text-slate-200 transition hover:bg-rose-600 disabled:opacity-40 disabled:hover:bg-ink-700"
        >
          <RotateCcw size={14} /> 一鍵清空
        </button>
      </div>
      <div className={`grid ${componentItems.length > 9 ? 'grid-cols-5' : 'grid-cols-3'} ${big ? 'gap-2' : 'gap-1.5'}`} data-tour="comp-grid">
        {componentItems.map((it, idx) => {
          const n = counts[it.id] ?? 0;
          return (
            <div key={it.id} className="relative">
              <button
                type="button"
                data-tour={`comp-${idx}`}
                onClick={() => add(it.id)}
                onContextMenu={(e) => {
                  e.preventDefault();
                  remove(it.id);
                }}
                className={`animate-pop flex w-full flex-col items-center justify-center gap-1 rounded-xl ring-1 transition ${
                  big ? 'aspect-square p-1.5 short:p-1' : 'aspect-square p-1'
                } ${n ? 'bg-accent/10 ring-accent/70' : 'bg-ink-800 ring-ink-700 hover:bg-ink-700'}`}
                title={`${it.name}（點擊 +1，右鍵 −1）`}
              >
                <img
                  src={it.icon}
                  alt={it.name}
                  draggable={false}
                  className={`rounded-lg ${big ? 'h-[58%] w-[58%]' : 'h-[56%] w-[56%]'} ${n ? '' : 'opacity-80'}`}
                />
                <span className={`w-full truncate text-center ${big ? 'text-xs' : 'text-[10px]'} text-slate-300`}>
                  {hotkeys && <kbd className="mr-0.5 rounded bg-ink-900 px-0.5 font-mono text-[9px] text-slate-500">{(idx + 1) % 10}</kbd>}
                  {it.name}
                </span>
              </button>
              {n > 0 && (
                <>
                  <span
                    className={`pointer-events-none absolute -top-1.5 -right-1.5 flex items-center justify-center rounded-full bg-accent font-black text-ink-900 shadow ${
                      big ? 'h-7 min-w-7 px-1 text-sm' : 'h-5 min-w-5 px-1 text-xs'
                    }`}
                  >
                    {n}
                  </span>
                  <button
                    type="button"
                    onClick={() => remove(it.id)}
                    aria-label={`減少 ${it.name}`}
                    className={`absolute top-0.5 left-0.5 flex items-center justify-center rounded-full bg-ink-900/85 text-slate-200 ring-1 ring-ink-500 hover:bg-rose-600 ${
                      big ? 'h-8 w-8 short:h-7 short:w-7' : 'h-5 w-5'
                    }`}
                  >
                    <Minus size={big ? 16 : 12} />
                  </button>
                </>
              )}
            </div>
          );
        })}
      </div>
      {hotkeys && <p className="mt-2 text-[11px] text-slate-500">快捷鍵：1–9、0 加入散件（0＝平底鍋），Shift+數字 減少，Delete 清空</p>}
    </section>
  );
}
