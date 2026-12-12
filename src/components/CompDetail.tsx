import { useState, type ReactNode } from 'react';
import { PencilLine, Pin, PinOff } from 'lucide-react';
import { usePlannerStore } from '../store/usePlannerStore';
import type { Comp, CompStage } from '../types';
import { championById, itemById } from '../data';
import { useComponentCounts } from '../hooks/useTft';
import { useTftStore } from '../store/useTftStore';
import { ChampionAvatar, ItemIcon, TierBadge } from './icons';
import { HexBoard } from './HexBoard';

/** 成裝 = 散件 A + 散件 B；已擁有的散件亮起 */
export function ItemRecipe({ itemId, size = 28 }: { itemId: string; size?: number }) {
  const counts = useComponentCounts();
  const it = itemById.get(itemId);
  if (!it) return null;
  const small = Math.round(size * 0.72);
  return (
    <div className="flex items-center gap-1.5">
      <ItemIcon id={itemId} size={size} />
      <span className="min-w-0 flex-1 truncate text-sm text-slate-200">{it.name}</span>
      {it.composition.length === 2 && (
        <span className="flex items-center gap-0.5 text-slate-500">
          <ItemIcon id={it.composition[0]} size={small} dim={!counts[it.composition[0]]} />
          <span className="text-xs">+</span>
          <ItemIcon
            id={it.composition[1]}
            size={small}
            dim={
              it.composition[0] === it.composition[1] ? (counts[it.composition[1]] ?? 0) < 2 : !counts[it.composition[1]]
            }
          />
        </span>
      )}
    </div>
  );
}

export function PinButton({ comp, variant = 'icon' }: { comp: Comp; variant?: 'icon' | 'full' }) {
  const pinned = useTftStore((s) => s.pinnedCompId === comp.id);
  const togglePin = useTftStore((s) => s.togglePin);
  const base = pinned ? 'bg-gold text-ink-900' : 'bg-ink-700 text-slate-200 hover:bg-ink-600';
  return (
    <button
      type="button"
      onClick={(e) => {
        e.stopPropagation();
        togglePin(comp.id);
      }}
      aria-pressed={pinned}
      data-tour="pin-btn"
      className={`animate-pop inline-flex shrink-0 items-center justify-center gap-1.5 rounded-lg font-semibold transition-colors ${base} ${
        variant === 'full' ? 'h-11 px-4 text-sm' : 'h-10 w-10'
      }`}
      title={pinned ? '取消釘選' : '釘選為本局陣容'}
    >
      {pinned ? <PinOff size={18} /> : <Pin size={18} />}
      {variant === 'full' && (pinned ? '取消釘選' : '釘選本局')}
    </button>
  );
}

export function CompMeta({ comp }: { comp: Comp }) {
  return (
    <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-slate-400">
      {comp.isReroll && <span className="rounded bg-emerald-500/15 px-1.5 text-emerald-300">重抽</span>}
      {comp.level != null && !comp.isReroll && <span className="rounded bg-sky-500/15 px-1.5 text-sky-300">升 {comp.level}</span>}
      {comp.avgPlacement != null && (
        <span>
          平均名次 <b className="text-slate-100">{comp.avgPlacement.toFixed(2)}</b>
        </span>
      )}
      {comp.top4Rate != null && (
        <span>
          前四 <b className="text-slate-100">{(comp.top4Rate * 100).toFixed(1)}%</b>
        </span>
      )}
      {comp.winRate != null && (
        <span>
          吃雞 <b className="text-slate-100">{(comp.winRate * 100).toFixed(1)}%</b>
        </span>
      )}
    </div>
  );
}

/** 完整陣容詳情：棋盤 + 持裝者的合成路線 */
export function CompDetail({
  comp,
  boardSize = 'md',
  showHeader = false,
  split = false,
  afterBoard,
  sidePanel,
}: {
  comp: Comp;
  boardSize?: 'sm' | 'md' | 'lg';
  showHeader?: boolean;
  /** 手機橫向：棋盤與合成路線左右並排 */
  split?: boolean;
  /** 插在棋盤與合成路線之間的內容（例如賽中快速面板） */
  afterBoard?: ReactNode;
  /** 橫向時右欄的額外分頁（例如賽中快速面板），會與「合成路線」切換 */
  sidePanel?: { label: string; node: ReactNode };
}) {
  const [side, setSide] = useState<'panel' | 'recipes'>('panel');
  const [stageKey, setStageKey] = useState<string>('final');
  const stages = comp.stages ?? [];
  const stage = stages.find((s) => s.key === stageKey) ?? null;
  const shown = stage ? stageAsComp(comp, stage) : comp;
  const carriers = [...comp.champions]
    .filter((u) => u.items.length)
    .sort((a, b) => (a.role === 'carry' ? 0 : a.role === 'tank' ? 1 : 2) - (b.role === 'carry' ? 0 : b.role === 'tank' ? 1 : 2));
  const header = showHeader && (
    <div className="flex items-center gap-3">
      <TierBadge custom={comp.custom} tier={comp.tier} size="lg" />
      <div className="min-w-0 flex-1">
        <h2 className="truncate text-lg font-bold text-white">{comp.name}</h2>
        <CompMeta comp={comp} />
      </div>
      {split && <PinButton comp={comp} variant="full" />}
    </div>
  );
  const board = (
    <div className="rounded-xl bg-ink-850 p-2 ring-1 ring-ink-700" data-tour="pinned-board">
      {stages.length > 0 && <StageTabs comp={comp} value={stageKey} onChange={setStageKey} />}
      <HexBoard comp={shown} size={boardSize} />
      {stages.length > 0 && <StageHint comp={comp} stageKey={stageKey} />}
    </div>
  );
  const recipes = (
    <div>
      <h3 className="mb-2 text-xs font-semibold tracking-wider text-slate-400">裝備合成路線</h3>
      <div className={`grid gap-2 ${split ? '' : 'sm:grid-cols-2'}`}>
        {carriers.map((u) => (
          <div key={u.id} className="rounded-xl bg-ink-800 p-2.5 ring-1 ring-ink-700">
            <div className="mb-2 flex items-center gap-2">
              <ChampionAvatar id={u.id} size={32} highlight={u.role} star={u.star} />
              <span className="font-semibold text-slate-100">{championById.get(u.id)?.name ?? u.id}</span>
            </div>
            <div className="space-y-1.5">
              {u.items.map((id, i) => (
                <ItemRecipe key={i} itemId={id} />
              ))}
            </div>
          </div>
        ))}
        {!carriers.length && <p className="text-sm text-slate-500">此陣容沒有推薦裝備資料。</p>}
      </div>
    </div>
  );
  if (split) {
    const showPanel = sidePanel && side === 'panel';
    return (
      <div className="space-y-3 short:space-y-2">
        {header}
        <div className="grid items-start gap-3 [grid-template-columns:minmax(0,1fr)_minmax(0,1fr)]">
          <div>{board}</div>
          <div>
            {sidePanel && (
              <div className="mb-2 flex gap-1 rounded-xl bg-ink-850 p-1 ring-1 ring-ink-700">
                {(
                  [
                    ['panel', sidePanel.label],
                    ['recipes', '合成路線'],
                  ] as const
                ).map(([k, l]) => (
                  <button
                    key={k}
                    type="button"
                    onClick={() => setSide(k)}
                    className={`h-9 flex-1 rounded-lg text-sm font-semibold ${side === k ? 'bg-ink-700 text-white' : 'text-slate-400'}`}
                  >
                    {l}
                  </button>
                ))}
              </div>
            )}
            <div className="relative">
              <div className="scrollbar-thin max-h-[calc(100dvh-6rem-env(safe-area-inset-bottom))] overflow-y-auto pb-6">{showPanel ? sidePanel.node : recipes}</div>
              {/* 底部漸層：提示還可以往下捲 */}
              <div className="pointer-events-none absolute inset-x-0 bottom-0 h-6 bg-linear-to-t from-ink-900 to-transparent" />
            </div>
          </div>
        </div>
      </div>
    );
  }
  return (
    <div className="space-y-4">
      {header}
      {board}
      {afterBoard}
      {recipes}
    </div>
  );
}

/** 把陣容載入排陣頁，改成自己的版本後再「儲存為我的陣容」 */
export function EditAsCustomButton({ comp, onDone }: { comp: Comp; onDone?: () => void }) {
  return (
    <button
      type="button"
      onClick={() => {
        const p = usePlannerStore.getState();
        p.setBoard(comp.champions.filter((u) => u.row != null && u.col != null).map((u) => ({ id: u.id, star: u.star ?? 2, items: [...u.items], row: u.row!, col: u.col! })));
        p.setLevel(Math.max(comp.level ?? 0, comp.champions.length));
        goPlanBoard();
        onDone?.();
      }}
      className="inline-flex h-10 shrink-0 items-center gap-1.5 rounded-lg bg-ink-700 px-3 text-sm font-semibold text-slate-200 hover:bg-sky-600"
      title="載入到排陣頁，修改後存成自己的陣容"
    >
      <PencilLine size={16} /> 改成自訂
    </button>
  );
}

export function goPlanBoard() {
  const s = useTftStore.getState();
  s.setOpenCompId(null);
  s.setPlanView('board');
  s.setMobileTab('plan');
  s.setDesktopMode('plan');
  window.scrollTo({ top: 0 });
}

const STAGE_LABEL: Record<string, string> = { opening: '開局', early: '前期', mid: '中期', final: '最終' };

/** 把過渡階段的棋盤轉成可以畫的 Comp（沿用最終陣容的主C/主坦標記，裝備只在最終顯示） */
function stageAsComp(comp: Comp, stage: CompStage): Comp {
  const roleOf = new Map(comp.champions.map((u) => [u.id, u.role]));
  return {
    ...comp,
    champions: stage.units.map((u) => ({ id: u.id, row: u.row, col: u.col, star: u.star, items: [], role: roleOf.get(u.id) ?? null })),
  };
}

function stageIds(comp: Comp, key: string): string[] {
  if (key === 'final') return comp.champions.map((u) => u.id);
  return comp.stages?.find((s) => s.key === key)?.units.map((u) => u.id) ?? [];
}

function StageTabs({ comp, value, onChange }: { comp: Comp; value: string; onChange: (k: string) => void }) {
  const list = [...(comp.stages ?? []).map((s) => ({ key: s.key, level: s.level })), { key: 'final', level: comp.level ?? comp.champions.length }];
  return (
    <div className="mb-2 flex gap-1 rounded-lg bg-ink-900 p-0.5" role="tablist" aria-label="陣容階段">
      {list.map((s, i) => (
        <button
          key={s.key}
          type="button"
          role="tab"
          aria-selected={value === s.key}
          onClick={() => onChange(s.key)}
          className={`flex h-9 flex-1 items-center justify-center gap-1 rounded-md text-xs font-semibold whitespace-nowrap ${
            value === s.key ? 'bg-accent text-ink-900' : 'text-slate-300 hover:bg-ink-700'
          }`}
        >
          {i > 0 && <span className={value === s.key ? 'text-ink-900/60' : 'text-slate-600'}>›</span>}
          {STAGE_LABEL[s.key]}
          <span className={`font-normal ${value === s.key ? 'text-ink-900/70' : 'text-slate-500'}`}>{s.level}級</span>
        </button>
      ))}
    </div>
  );
}

/** 這一階段相對上一階段新增 / 移除了誰 */
function StageHint({ comp, stageKey }: { comp: Comp; stageKey: string }) {
  const order = [...(comp.stages ?? []).map((s) => s.key as string), 'final'];
  const idx = order.indexOf(stageKey);
  const cur = stageIds(comp, stageKey);
  const prev = idx > 0 ? stageIds(comp, order[idx - 1]) : [];
  const name = (id: string) => championById.get(id)?.name ?? id;
  const added = cur.filter((id) => !prev.includes(id)).map(name);
  const removed = prev.filter((id) => !cur.includes(id)).map(name);
  const stage = comp.stages?.find((s) => s.key === stageKey);
  return (
    <div className="mt-2 space-y-0.5 px-1 text-[11px] leading-relaxed">
      {idx === 0 ? (
        <p className="text-slate-300">先上：{cur.map(name).join('、')}</p>
      ) : (
        <>
          {added.length > 0 && <p className="text-emerald-300">＋ 加入：{added.join('、')}</p>}
          {removed.length > 0 && <p className="text-rose-300">－ 換掉：{removed.join('、')}</p>}
          {!added.length && !removed.length && <p className="text-slate-400">棋子相同，升星或補裝備</p>}
        </>
      )}
      {stage?.games ? (
        <p className="text-slate-500">
          OP.GG {stage.games.toLocaleString()} 場{stage.top4Rate != null ? ` · 前四 ${Math.round(stage.top4Rate * 100)}%` : ''}
        </p>
      ) : stageKey === 'final' ? (
        <p className="text-slate-500">裝備請看下方合成路線</p>
      ) : null}
    </div>
  );
}
