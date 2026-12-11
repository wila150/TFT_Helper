import { ChevronDown } from 'lucide-react';
import type { RankedComp } from '../utils/itemMatcher';
import { carryOf } from '../utils/itemMatcher';
import { useTftStore } from '../store/useTftStore';
import { ChampionAvatar, ItemIcon, TierBadge } from './icons';
import { CompDetail, CompMeta, EditAsCustomButton, PinButton } from './CompDetail';

function FitBar({ fit, matched, total, craftable }: { fit: number; matched: number; total: number; craftable: number }) {
  const pct = Math.round(fit * 100);
  const color = pct >= 60 ? 'bg-emerald-400' : pct >= 30 ? 'bg-amber-400' : 'bg-slate-500';
  return (
    <div className="flex items-center gap-2 text-[11px] text-slate-400">
      <span className="shrink-0">契合度</span>
      <div className="h-1.5 flex-1 overflow-hidden rounded-full bg-ink-700">
        <div className={`h-full rounded-full ${color} transition-all`} style={{ width: `${pct}%` }} />
      </div>
      <span className="shrink-0 tabular-nums">
        <b className="text-slate-100">{pct}%</b>（{matched}/{total}）{craftable > 0 && <span className="text-emerald-300"> 可合 {craftable}</span>}
      </span>
    </div>
  );
}

/** 電腦版卡片：點擊展開完整站位與裝備 */
export function CompCard({ ranked, showFit }: { ranked: RankedComp; showFit: boolean }) {
  const { comp, fit } = ranked;
  const open = useTftStore((s) => s.openCompId === comp.id);
  const setOpen = useTftStore((s) => s.setOpenCompId);
  const carry = carryOf(comp);

  return (
    <article
      id={`comp-${comp.id}`}
      className={`rounded-2xl bg-ink-800 ring-1 transition ${open ? 'col-span-full ring-accent/60' : 'ring-ink-700 hover:ring-ink-500'}`}
    >
      <div role="button" tabIndex={0} onClick={() => setOpen(open ? null : comp.id)} onKeyDown={(e) => e.key === 'Enter' && setOpen(open ? null : comp.id)} className="cursor-pointer space-y-3 p-4">
        <div className="flex items-start gap-3">
          <TierBadge custom={comp.custom} tier={comp.tier} />
          <div className="min-w-0 flex-1">
            <h3 className="truncate font-bold text-white">{comp.name}</h3>
            <CompMeta comp={comp} />
          </div>
          <PinButton comp={comp} />
          <ChevronDown size={20} className={`mt-2 shrink-0 text-slate-500 transition ${open ? 'rotate-180' : ''}`} />
        </div>

        {carry && (
          <div className="flex items-center gap-2 rounded-xl bg-ink-900/60 p-2">
            <ChampionAvatar id={carry.id} size={44} highlight="carry" star={carry.star} />
            <div className="flex gap-1">
              {carry.items.map((id, i) => (
                <ItemIcon key={i} id={id} size={30} />
              ))}
            </div>
          </div>
        )}

        <div className="flex flex-wrap gap-1.5">
          {comp.champions.map((u) => (
            <ChampionAvatar key={u.id} id={u.id} size={30} highlight={u.role === 'tank' ? 'tank' : null} />
          ))}
        </div>

        {showFit && fit.total > 0 && <FitBar fit={fit.fit} matched={fit.matched} total={fit.total} craftable={fit.craftableNow.length} />}
      </div>

      {open && (
        <div className="border-t border-ink-700 p-4">
          <div className="mx-auto max-w-3xl space-y-3">
            {!comp.custom && (
              <div className="flex justify-end">
                <EditAsCustomButton comp={comp} />
              </div>
            )}
            <CompDetail comp={comp} boardSize="lg" />
          </div>
        </div>
      )}
    </article>
  );
}

/** 手機版精簡卡片：陣容名、主C + 三神裝、強度、一鍵釘選；點擊開抽屜 */
export function CompCardMobile({ ranked, showFit }: { ranked: RankedComp; showFit: boolean }) {
  const { comp, fit } = ranked;
  const setOpen = useTftStore((s) => s.setOpenCompId);
  const carry = carryOf(comp);
  return (
    <article
      onClick={() => setOpen(comp.id)}
      className="animate-pop flex items-center gap-3 rounded-2xl bg-ink-800 p-3 ring-1 ring-ink-700 active:bg-ink-700"
    >
      {carry && <ChampionAvatar id={carry.id} size={56} highlight="carry" />}
      <div className="min-w-0 flex-1 space-y-1.5">
        <div className="flex items-center gap-2">
          <TierBadge custom={comp.custom} tier={comp.tier} size="sm" />
          <h3 className="truncate font-bold text-white">{comp.name}</h3>
        </div>
        <div className="flex items-center gap-1">
          {carry?.items.map((id, i) => <ItemIcon key={i} id={id} size={26} />)}
          {comp.avgPlacement != null && <span className="ml-auto text-xs text-slate-400">均 {comp.avgPlacement.toFixed(2)}</span>}
        </div>
        {showFit && fit.total > 0 && (
          <div className="h-1 overflow-hidden rounded-full bg-ink-700">
            <div className="h-full rounded-full bg-emerald-400" style={{ width: `${Math.round(fit.fit * 100)}%` }} />
          </div>
        )}
      </div>
      <PinButton comp={comp} />
    </article>
  );
}
