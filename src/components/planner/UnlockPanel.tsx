import { useMemo, useState, type ReactNode } from 'react';
import { CheckCircle2, CircleDashed, HelpCircle, KeyRound, Plus } from 'lucide-react';
import { boardChampions, championById, comps, itemById, traitByName } from '../../data';
import { usePlannerStore } from '../../store/usePlannerStore';
import { analyzeUnlocks, type CondStatus } from '../../utils/unlock';
import { ChampionAvatar, TierBadge } from '../icons';
import { Card } from './Panels';

const ICON: Record<CondStatus, ReactNode> = {
  done: <CheckCircle2 size={16} className="shrink-0 text-emerald-400" />,
  todo: <CircleDashed size={16} className="shrink-0 text-amber-300" />,
  manual: <HelpCircle size={16} className="shrink-0 text-slate-500" />,
};

type Filter = 'all' | 'near' | 'meta';

export function UnlockPanel() {
  const board = usePlannerStore((s) => s.board);
  const level = usePlannerStore((s) => s.level);
  const setBoard = usePlannerStore((s) => s.setBoard);
  const [filter, setFilter] = useState<Filter>('near');

  const list = useMemo(
    () => analyzeUnlocks({ board, level, champions: boardChampions.concat([...championById.values()].filter((c) => c.cost > 5)), championById, traitByName, itemById }, comps),
    [board, level],
  );
  const shown = list.filter((u) => (filter === 'near' ? u.score > 0 || u.ready : filter === 'meta' ? u.comps.length >= 3 : true));

  const addToBoard = (id: string) => {
    const c = championById.get(id);
    const taken = new Set(board.map((u) => `${u.row},${u.col}`));
    const rows = (c?.range ?? 1) > 1 ? [3, 2, 1, 0] : [0, 1, 2, 3];
    for (const r of rows)
      for (const col of [3, 2, 4, 1, 5, 0, 6])
        if (!taken.has(`${r},${col}`)) {
          setBoard([...board, { id, star: 1, items: [], row: r, col }]);
          return;
        }
  };

  return (
    <div className="space-y-3">
      <Card title="解鎖指南" icon={<KeyRound size={18} className="text-amber-300" />}>
        <p className="text-xs leading-relaxed text-slate-400">
          Set 19 有 {list.length} 隻英雄要先達成條件才會出現在商店。下面依你「排陣」頁的棋盤（{board.length} 隻、{level} 級）逐條檢查；
          <span className="text-emerald-300">綠勾</span>＝已達成、<span className="text-amber-300">虛線</span>＝還差、<span className="text-slate-500">問號</span>＝遊戲事件（擊殺、搜牌、施法等）工具無法判斷。點「＋」可以把建議英雄加到棋盤試算。
        </p>
        <div className="mt-3 flex gap-1.5">
          {(
            [
              ['near', '有進度的'],
              ['meta', '強勢陣容常用'],
              ['all', '全部'],
            ] as [Filter, string][]
          ).map(([k, l]) => (
            <button key={k} type="button" onClick={() => setFilter(k)} className={`h-9 flex-1 rounded-lg text-xs font-semibold ${filter === k ? 'bg-accent text-ink-900' : 'bg-ink-900 text-slate-300 ring-1 ring-ink-600'}`}>
              {l}
            </button>
          ))}
        </div>
      </Card>

      {!shown.length && <p className="rounded-xl bg-ink-800/60 p-4 text-center text-sm text-slate-500">{filter === 'near' ? '目前棋盤還沒有任何解鎖進度，切到「全部」看所有條件。' : '沒有符合的英雄。'}</p>}

      <div className="grid gap-2 lg:grid-cols-2">
        {shown.map((u) => {
          const bestComp = [...u.comps].sort((a, b) => (a.avgPlacement ?? 9) - (b.avgPlacement ?? 9))[0];
          return (
            <article key={u.champion.id} className={`rounded-2xl bg-ink-800 p-3 ring-1 ${u.ready ? 'ring-emerald-400/60' : 'ring-ink-700'}`}>
              <div className="flex items-center gap-2.5">
                <ChampionAvatar id={u.champion.id} size={44} />
                <div className="min-w-0 flex-1">
                  <div className="flex items-center gap-1.5">
                    <span className="truncate font-bold text-white">{u.champion.name}</span>
                    <span className="text-[11px] text-slate-400">{u.champion.cost} 費</span>
                    {u.ready && <span className="rounded bg-emerald-500/20 px-1.5 text-[11px] font-semibold text-emerald-300">可解鎖</span>}
                  </div>
                  <div className="truncate text-[11px] text-slate-500">{u.champion.traits.join(' · ')}</div>
                </div>
                {u.comps.length > 0 && (
                  <div className="shrink-0 text-right text-[11px] text-slate-400">
                    <div>{u.comps.length} 套陣容使用</div>
                    {bestComp && (
                      <div className="flex items-center justify-end gap-1">
                        <TierBadge tier={bestComp.tier} size="sm" />
                        均 {bestComp.avgPlacement?.toFixed(2) ?? '—'}
                      </div>
                    )}
                  </div>
                )}
              </div>
              <ul className="mt-2.5 space-y-2">
                {u.conds.map((c, i) => (
                  <li key={i} className="rounded-xl bg-ink-900/60 p-2">
                    <div className="flex items-start gap-1.5 text-xs text-slate-200">
                      {ICON[c.status]}
                      <span className="flex-1">{c.text}</span>
                      {c.progress && (
                        <span className={`shrink-0 font-semibold tabular-nums ${c.status === 'done' ? 'text-emerald-300' : 'text-amber-200'}`}>
                          {c.progress.have}/{c.progress.need}
                        </span>
                      )}
                    </div>
                    {c.progress && c.status !== 'done' && (
                      <div className="mt-1.5 h-1.5 overflow-hidden rounded-full bg-ink-700">
                        <div className="h-full rounded-full bg-amber-300" style={{ width: `${Math.min(100, (c.progress.have / Math.max(1, c.progress.need)) * 100)}%` }} />
                      </div>
                    )}
                    {c.note && <p className="mt-1 pl-5 text-[11px] text-slate-500">{c.note}</p>}
                    {c.helpers && c.helpers.length > 0 && (
                      <div className="mt-1.5 flex flex-wrap items-center gap-1.5 pl-5">
                        <span className="text-[11px] text-slate-500">可加入：</span>
                        {c.helpers.map((h) => (
                          <button
                            key={h.id}
                            type="button"
                            onClick={() => addToBoard(h.id)}
                            className="inline-flex items-center gap-1 rounded-lg bg-ink-800 py-0.5 pr-2 pl-0.5 text-[11px] text-slate-200 ring-1 ring-ink-600 hover:ring-accent"
                            title={`把 ${h.name} 加到棋盤試算`}
                          >
                            <ChampionAvatar id={h.id} size={22} title={false} />
                            {h.name}
                            <span className="text-slate-500">{h.cost}費</span>
                            <Plus size={12} className="text-accent" />
                          </button>
                        ))}
                      </div>
                    )}
                  </li>
                ))}
              </ul>
            </article>
          );
        })}
      </div>
    </div>
  );
}
