import type { Comp, CompUnit } from '../types';
import { championById, itemById } from '../data';

const ROWS = 4;
const COLS = 7;
const COST_BG: Record<number, string> = {
  1: 'bg-cost-1',
  2: 'bg-cost-2',
  3: 'bg-cost-3',
  4: 'bg-cost-4',
  5: 'bg-cost-5',
};

/**
 * 4x7 六角棋盤。row 0 = 前排（最上方，面向敵人）。
 * 版面用百分比計算：每格寬 = 100% / 7.5，奇數列右移半格，列與列重疊 1/4 高。
 */
export function HexBoard({ comp, size = 'md' }: { comp: Comp; size?: 'sm' | 'md' | 'lg' }) {
  const grid = new Map<string, CompUnit>();
  for (const u of comp.champions) if (u.row != null && u.col != null) grid.set(`${u.row},${u.col}`, u);
  const showNames = size !== 'sm';
  const itemSize = size === 'lg' ? 'w-[30%]' : 'w-[28%]';

  return (
    <div className="w-full select-none">
      <div className="mb-1 flex justify-between px-1 text-[10px] tracking-widest text-slate-500">
        <span>▲ 前排（敵方方向）</span>
        <span>{comp.champions.length} 人口</span>
      </div>
      <div className="w-full pb-[2%]">
        {Array.from({ length: ROWS }, (_, r) => (
          <div key={r} className="flex w-full" style={{ marginTop: r === 0 ? 0 : '-3.6%' }}>
            {Array.from({ length: COLS }, (_, c) => {
              const u = grid.get(`${r},${c}`);
              const champ = u ? championById.get(u.id) : undefined;
              return (
                <div
                  key={c}
                  className="relative aspect-[1/1.1547] w-[13.333%]"
                  style={{ transform: r % 2 === 1 ? 'translateX(50%)' : undefined }}
                >
                  <div
                    className={`hex absolute inset-[4%] ${
                      u ? `${COST_BG[champ?.cost ?? 1] ?? 'bg-cost-5'}` : 'bg-ink-700/70'
                    } ${u?.role === 'carry' ? 'brightness-110' : ''}`}
                  >
                    {u && champ ? (
                      <div className="hex absolute inset-[6%] overflow-hidden bg-ink-900">
                        <img src={champ.icon} alt={champ.name} loading="lazy" className="h-full w-full object-cover" draggable={false} />
                        {showNames && (
                          <div className="absolute inset-x-0 bottom-[18%] truncate bg-black/55 text-center text-[clamp(8px,1.6vw,12px)] leading-tight font-medium text-white">
                            {champ.name}
                          </div>
                        )}
                      </div>
                    ) : null}
                  </div>
                  {u?.role && (
                    <span
                      className={`absolute top-[2%] left-1/2 z-10 -translate-x-1/2 rounded px-1 text-[clamp(8px,1.3vw,11px)] leading-tight font-bold whitespace-nowrap shadow ${
                        u.role === 'carry' ? 'bg-gold text-ink-900' : 'bg-sky-500 text-white'
                      }`}
                    >
                      {u.role === 'carry' ? '主C' : '主坦'}
                    </span>
                  )}
                  {u && u.items.length > 0 && (
                    <div className="absolute inset-x-0 -bottom-[2%] z-10 flex justify-center gap-[2%]">
                      {u.items.map((id, i) => {
                        const it = itemById.get(id);
                        return (
                          <img
                            key={i}
                            src={it?.icon}
                            alt={it?.name ?? id}
                            title={it?.name}
                            className={`${itemSize} aspect-square rounded-sm ring-1 ring-black/70`}
                            loading="lazy"
                          />
                        );
                      })}
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        ))}
      </div>
    </div>
  );
}
