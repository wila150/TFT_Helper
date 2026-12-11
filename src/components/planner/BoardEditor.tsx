import { useState } from 'react';
import { ArrowRightLeft, Plus, Star, Trash2, Eraser } from 'lucide-react';
import { championById, itemById } from '../../data';
import { usePlannerStore } from '../../store/usePlannerStore';
import { ChampionAvatar, ItemIcon } from '../icons';
import { ChampionPicker, ItemPicker } from './Pickers';

const ROWS = 4;
const COLS = 7;
const COST_BG: Record<number, string> = { 1: 'bg-cost-1', 2: 'bg-cost-2', 3: 'bg-cost-3', 4: 'bg-cost-4', 5: 'bg-cost-5' };

type Cell = { row: number; col: number };

/**
 * 可編輯的 4×7 棋盤
 * 點空格：放英雄（若已選取棋子則移動過去）；點棋子：選取；拖曳（桌機）：移動 / 交換
 */
export function BoardEditor({ compact = false }: { compact?: boolean }) {
  const board = usePlannerStore((s) => s.board);
  const level = usePlannerStore((s) => s.level);
  const setLevel = usePlannerStore((s) => s.setLevel);
  const place = usePlannerStore((s) => s.placeUnit);
  const move = usePlannerStore((s) => s.moveUnit);
  const remove = usePlannerStore((s) => s.removeUnit);
  const setStar = usePlannerStore((s) => s.setStar);
  const addItem = usePlannerStore((s) => s.addItem);
  const removeItem = usePlannerStore((s) => s.removeItem);
  const clear = usePlannerStore((s) => s.clearBoard);

  const [sel, setSel] = useState<Cell | null>(null);
  const [pickAt, setPickAt] = useState<Cell | null>(null);
  const [itemFor, setItemFor] = useState<Cell | null>(null);
  const [drag, setDrag] = useState<Cell | null>(null);

  const unitAt = (r: number, c: number) => board.find((u) => u.row === r && u.col === c);
  const selected = sel ? unitAt(sel.row, sel.col) : undefined;
  const over = board.length > level;

  const onCell = (r: number, c: number) => {
    const u = unitAt(r, c);
    if (sel && (sel.row !== r || sel.col !== c) && selected) {
      move(sel.row, sel.col, r, c);
      setSel({ row: r, col: c });
      return;
    }
    if (u) setSel(sel && sel.row === r && sel.col === c ? null : { row: r, col: c });
    else setPickAt({ row: r, col: c });
  };

  return (
    <div className="space-y-3 short:space-y-2">
      {/* 工具列 */}
      <div className="flex flex-wrap items-center gap-2">
        <div className="flex h-10 items-center rounded-xl bg-ink-800 ring-1 ring-ink-700">
          <button type="button" onClick={() => setLevel(level - 1)} className="h-10 w-10 text-lg text-slate-300 active:bg-ink-700" aria-label="降低等級">
            −
          </button>
          <span className={`min-w-20 text-center text-sm ${over ? 'text-rose-300' : 'text-slate-200'}`}>
            {level} 級 · <b>{board.length}</b>/{level}
          </span>
          <button type="button" onClick={() => setLevel(level + 1)} className="h-10 w-10 text-lg text-slate-300 active:bg-ink-700" aria-label="提高等級">
            +
          </button>
        </div>
        <span className="hidden text-xs text-slate-500 sm:inline short:hidden">點空格放英雄 · 點棋子選取 · 選取後點其他格移動{compact ? '' : ' · 桌機可拖曳'}</span>
        <button
          type="button"
          onClick={() => {
            clear();
            setSel(null);
          }}
          disabled={!board.length}
          className="ml-auto inline-flex h-10 items-center gap-1 rounded-xl bg-ink-800 px-3 text-sm text-slate-300 ring-1 ring-ink-700 hover:bg-rose-600 disabled:opacity-40"
        >
          <Eraser size={16} /> 清空
        </button>
      </div>

      {/* 棋盤（矮螢幕時依高度縮放，讓整個棋盤一次看完） */}
      <div className="rounded-2xl bg-ink-850 p-2 ring-1 ring-ink-700 short:mx-auto short:max-w-[calc((100dvh-150px)*1.6)]">
        <div className="mb-1 px-1 text-[10px] tracking-widest text-slate-500">▲ 前排（敵方方向）</div>
        <div className="w-full pb-[2%]">
          {Array.from({ length: ROWS }, (_, r) => (
            <div key={r} className="flex w-full" style={{ marginTop: r === 0 ? 0 : '-3.6%' }}>
              {Array.from({ length: COLS }, (_, c) => {
                const u = unitAt(r, c);
                const champ = u ? championById.get(u.id) : undefined;
                const isSel = sel?.row === r && sel?.col === c;
                const isTarget = !!sel && !isSel;
                return (
                  <div
                    key={c}
                    className="relative aspect-[1/1.1547] w-[13.333%]"
                    style={{ transform: r % 2 === 1 ? 'translateX(50%)' : undefined }}
                    onDragOver={(e) => drag && e.preventDefault()}
                    onDrop={(e) => {
                      e.preventDefault();
                      if (drag) move(drag.row, drag.col, r, c);
                      setDrag(null);
                      setSel(null);
                    }}
                  >
                    <button
                      type="button"
                      onClick={() => onCell(r, c)}
                      draggable={!!u}
                      onDragStart={() => u && setDrag({ row: r, col: c })}
                      onDragEnd={() => setDrag(null)}
                      aria-label={champ ? `${champ.name}（${r + 1} 排 ${c + 1} 格）` : `空格 ${r + 1} 排 ${c + 1} 格`}
                      className={`hex absolute inset-[4%] transition ${
                        u ? (COST_BG[champ?.cost ?? 1] ?? 'bg-cost-5') : isTarget ? 'bg-accent/25 hover:bg-accent/40' : 'bg-ink-700/70 hover:bg-ink-600'
                      } ${isSel ? 'ring-0 brightness-125' : ''}`}
                    >
                      {u && champ ? (
                        <span className="hex absolute inset-[7%] overflow-hidden bg-ink-900">
                          <img src={champ.icon} alt="" className="h-full w-full object-cover" draggable={false} />
                        </span>
                      ) : (
                        <Plus className="absolute top-1/2 left-1/2 -translate-x-1/2 -translate-y-1/2 text-slate-600" size={16} />
                      )}
                    </button>
                    {isSel && <span className="hex pointer-events-none absolute inset-0 bg-accent/40 mix-blend-screen" />}
                    {u && u.star > 1 && (
                      <span className="pointer-events-none absolute top-[4%] left-1/2 z-10 -translate-x-1/2 text-[clamp(8px,1.6vw,12px)] leading-none text-gold drop-shadow">
                        {'★'.repeat(u.star)}
                      </span>
                    )}
                    {u && u.items.length > 0 && (
                      <div className="pointer-events-none absolute inset-x-0 -bottom-[2%] z-10 flex justify-center gap-[2%]">
                        {u.items.map((id, i) => (
                          <img key={i} src={itemById.get(id)?.icon} alt="" className="aspect-square w-[28%] rounded-sm ring-1 ring-black/70" />
                        ))}
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
          ))}
        </div>
      </div>

      {/* 選取的棋子 */}
      {selected && sel ? (
        <div className="rounded-2xl bg-ink-800 p-3 ring-1 ring-accent/50">
          <div className="flex items-center gap-3">
            <ChampionAvatar id={selected.id} size={48} />
            <div className="min-w-0 flex-1">
              <div className="truncate font-bold text-white">{championById.get(selected.id)?.name}</div>
              <div className="truncate text-xs text-slate-400">{championById.get(selected.id)?.traits.join(' · ')}</div>
            </div>
            <button
              type="button"
              onClick={() => {
                remove(sel.row, sel.col);
                setSel(null);
              }}
              className="flex h-10 w-10 items-center justify-center rounded-xl bg-ink-700 text-slate-300 hover:bg-rose-600"
              aria-label="移除"
            >
              <Trash2 size={18} />
            </button>
          </div>
          <div className="mt-3 flex flex-wrap items-center gap-2">
            <div className="flex overflow-hidden rounded-xl ring-1 ring-ink-600">
              {[1, 2, 3].map((n) => (
                <button
                  key={n}
                  type="button"
                  onClick={() => setStar(sel.row, sel.col, n)}
                  className={`flex h-10 items-center gap-0.5 px-3 text-sm font-semibold ${selected.star === n ? 'bg-gold text-ink-900' : 'bg-ink-900 text-slate-300'}`}
                >
                  {n}
                  <Star size={14} fill="currentColor" />
                </button>
              ))}
            </div>
            <div className="flex gap-1.5">
              {[0, 1, 2].map((i) => {
                const id = selected.items[i];
                return id ? (
                  <button
                    key={i}
                    type="button"
                    onClick={() => removeItem(sel.row, sel.col, i)}
                    className="relative rounded-lg ring-1 ring-ink-600 hover:ring-rose-500"
                    title={`移除 ${itemById.get(id)?.name}`}
                  >
                    <ItemIcon id={id} size={40} />
                  </button>
                ) : (
                  <button
                    key={i}
                    type="button"
                    onClick={() => setItemFor(sel)}
                    disabled={i > selected.items.length}
                    className="flex h-10 w-10 items-center justify-center rounded-lg border border-dashed border-ink-500 text-slate-500 hover:border-accent hover:text-accent disabled:opacity-30"
                    aria-label="加裝備"
                  >
                    <Plus size={18} />
                  </button>
                );
              })}
            </div>
            <span className="ml-auto inline-flex items-center gap-1 text-xs text-slate-500">
              <ArrowRightLeft size={14} /> 點其他格移動 / 交換
            </span>
          </div>
        </div>
      ) : (
        !board.length && <p className="rounded-xl bg-ink-800/60 p-3 text-center text-sm text-slate-500">點任一格放上英雄，或在右側「相似陣容」一鍵載入 OP.GG 陣容。</p>
      )}

      {pickAt && (
        <ChampionPicker
          onClose={() => setPickAt(null)}
          onPick={(id) => {
            place(id, pickAt.row, pickAt.col);
            setSel(pickAt);
            setPickAt(null);
          }}
        />
      )}
      {itemFor && (
        <ItemPicker
          onClose={() => setItemFor(null)}
          onPick={(id) => {
            addItem(itemFor.row, itemFor.col, id);
            setItemFor(null);
          }}
        />
      )}
    </div>
  );
}
