import { useState } from 'react';
import { ChevronDown } from 'lucide-react';
import { comps } from '../data';
import { useCraftable } from '../hooks/useTft';
import { compsUsingItem } from '../utils/itemMatcher';
import { useTftStore } from '../store/useTftStore';
import { ChampionAvatar, ItemIcon, TierBadge } from './icons';

/** 目前可合成的成裝列表；Hover（桌機）或點擊展開屬性與推薦陣容 */
export function CraftableList({ onOpenComp }: { onOpenComp?: (compId: string) => void }) {
  const craftable = useCraftable();
  const total = useTftStore((s) => s.selectedComponents.length);
  const [openId, setOpenId] = useState<string | null>(null);
  const [hoverId, setHoverId] = useState<string | null>(null);
  const setOpenCompId = useTftStore((s) => s.setOpenCompId);
  const openComp = onOpenComp ?? setOpenCompId;

  return (
    <section data-tour="craftable">
      <h2 className="mb-2 text-sm font-bold tracking-wide text-slate-200">
        可合成成裝 <span className="ml-1 text-xs font-normal text-slate-400">{craftable.length} 種</span>
      </h2>
      {!total && <p className="rounded-xl bg-ink-800/60 p-4 text-center text-sm text-slate-500">點選上方散件，這裡會即時列出可合成的成裝。</p>}
      {total > 0 && !craftable.length && (
        <p className="rounded-xl bg-ink-800/60 p-4 text-center text-sm text-slate-500">再多一件散件就能合成囉！</p>
      )}
      <ul className="space-y-1.5">
        {craftable.map(({ item, count }) => {
          const expanded = openId === item.id || hoverId === item.id;
          const users = expanded ? compsUsingItem(item.id, comps).slice(0, 4) : [];
          return (
            <li
              key={item.id}
              className={`rounded-xl ring-1 transition ${expanded ? 'bg-ink-800 ring-accent/50' : 'bg-ink-850 ring-ink-700'}`}
              onMouseEnter={() => window.matchMedia('(hover: hover)').matches && setHoverId(item.id)}
              onMouseLeave={() => setHoverId(null)}
            >
              <button
                type="button"
                onClick={() => setOpenId(openId === item.id ? null : item.id)}
                className="flex w-full items-center gap-2.5 p-2 text-left"
              >
                <ItemIcon id={item.id} size={38} />
                <div className="min-w-0 flex-1">
                  <div className="flex items-center gap-1.5">
                    <span className="truncate font-semibold text-slate-100">{item.name}</span>
                    {count > 1 && <span className="rounded bg-accent/20 px-1.5 text-xs font-bold text-accent">×{count}</span>}
                    {item.isEmblem && <span className="rounded bg-accent-2/25 px-1.5 text-[10px] text-purple-200">紋章</span>}
                  </div>
                  <div className="mt-0.5 flex items-center gap-0.5 text-slate-500">
                    <ItemIcon id={item.composition[0]} size={16} />
                    <span className="text-[10px]">+</span>
                    <ItemIcon id={item.composition[1]} size={16} />
                  </div>
                </div>
                <ChevronDown size={18} className={`shrink-0 text-slate-500 transition ${expanded ? 'rotate-180' : ''}`} />
              </button>
              {expanded && (
                <div className="space-y-2 border-t border-ink-700 px-3 pt-2 pb-3">
                  {item.desc ? (
                    <p className="text-xs leading-relaxed whitespace-pre-line text-slate-300">{item.desc}</p>
                  ) : (
                    <p className="text-xs text-slate-500">（無屬性說明）</p>
                  )}
                  {users.length > 0 ? (
                    <div>
                      <div className="mb-1 text-[11px] font-semibold text-slate-400">推薦配戴陣容</div>
                      <div className="space-y-1">
                        {users.map(({ comp, unit }) => (
                          <button
                            key={comp.id}
                            type="button"
                            onClick={() => openComp(comp.id)}
                            className="flex w-full items-center gap-2 rounded-lg bg-ink-900/60 p-1.5 text-left hover:bg-ink-700"
                          >
                            <TierBadge custom={comp.custom} tier={comp.tier} size="sm" />
                            <ChampionAvatar id={unit.id} size={26} highlight={unit.role} />
                            <span className="truncate text-xs text-slate-200">{comp.name}</span>
                          </button>
                        ))}
                      </div>
                    </div>
                  ) : (
                    <p className="text-[11px] text-slate-500">目前推薦陣容中沒有使用此裝備。</p>
                  )}
                </div>
              )}
            </li>
          );
        })}
      </ul>
    </section>
  );
}
