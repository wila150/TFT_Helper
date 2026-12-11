import type { Comp, CompUnit, Item, Tier } from '../types';

export type Counts = Map<string, number>;

/** ['A','A','B'] → Map{A:2,B:1} */
export function countComponents(ids: readonly string[]): Counts {
  const m: Counts = new Map();
  for (const id of ids) m.set(id, (m.get(id) ?? 0) + 1);
  return m;
}

/** 某成裝需要的散件數量 */
function recipeCounts(item: Item): Counts {
  return countComponents(item.composition);
}

/** 用目前的散件最多可做幾件 */
export function maxCraftable(item: Item, have: Counts): number {
  if (item.composition.length !== 2) return 0;
  let n = Infinity;
  for (const [id, need] of recipeCounts(item)) n = Math.min(n, Math.floor((have.get(id) ?? 0) / need));
  return Number.isFinite(n) ? n : 0;
}

export interface CraftableItem {
  item: Item;
  /** 可同時做出幾件 */
  count: number;
}

/** 依玩家散件列出所有可合成的成裝（非紋章優先、再依名稱） */
export function getCraftableItems(selected: readonly string[], items: readonly Item[]): CraftableItem[] {
  const have = countComponents(selected);
  const out: CraftableItem[] = [];
  for (const item of items) {
    if (item.isComponent) continue;
    const count = maxCraftable(item, have);
    if (count > 0) out.push({ item, count });
  }
  return out.sort((a, b) => Number(a.item.isEmblem) - Number(b.item.isEmblem) || a.item.name.localeCompare(b.item.name, 'zh-Hant'));
}

/** 陣容的關鍵持裝者：主C + 主坦（若沒標記，取裝備最多的兩位） */
export function keyUnits(comp: Comp): CompUnit[] {
  const marked = comp.champions.filter((u) => u.role === 'carry' || u.role === 'tank');
  if (marked.length) return marked.sort((a, b) => (a.role === 'carry' ? 0 : 1) - (b.role === 'carry' ? 0 : 1));
  return [...comp.champions].sort((a, b) => b.items.length - a.items.length).slice(0, 2).filter((u) => u.items.length);
}

export const carryOf = (comp: Comp): CompUnit | undefined =>
  comp.champions.find((u) => u.role === 'carry') ?? [...comp.champions].sort((a, b) => b.items.length - a.items.length)[0];

export const tankOf = (comp: Comp): CompUnit | undefined => comp.champions.find((u) => u.role === 'tank');

export interface CompFit {
  compId: string;
  /** 0–1：主C/主坦所需散件被玩家散件覆蓋的比例 */
  fit: number;
  matched: number;
  total: number;
  /** 以目前散件可直接做出的核心成裝（貪婪分配，不重複使用散件） */
  craftableNow: string[];
  /** 綜合排序分數 */
  score: number;
}

const TIER_BONUS: Record<Tier, number> = { OP: 5, S: 4, A: 3, B: 2, C: 1, D: 0 };

export function scoreComp(comp: Comp, selected: readonly string[], itemById: ReadonlyMap<string, Item>): CompFit {
  const need: Counts = new Map();
  const coreItems: Item[] = [];
  for (const u of keyUnits(comp)) {
    for (const id of u.items) {
      const it = itemById.get(id);
      if (!it || it.composition.length !== 2) continue;
      coreItems.push(it);
      for (const c of it.composition) need.set(c, (need.get(c) ?? 0) + 1);
    }
  }
  const have = countComponents(selected);
  let matched = 0;
  let total = 0;
  for (const [id, n] of need) {
    total += n;
    matched += Math.min(n, have.get(id) ?? 0);
  }

  // 貪婪：依序扣掉散件，看能直接合出哪些核心裝
  const pool = new Map(have);
  const craftableNow: string[] = [];
  for (const it of coreItems) {
    if (maxCraftable(it, pool) > 0) {
      craftableNow.push(it.id);
      for (const c of it.composition) pool.set(c, (pool.get(c) ?? 0) - 1);
    }
  }

  const fit = total ? matched / total : 0;
  const placementBonus = comp.avgPlacement ? Math.max(0, 5 - comp.avgPlacement) : 0;
  const score = fit * 100 + craftableNow.length * 12 + TIER_BONUS[comp.tier] * 1.5 + placementBonus;
  return { compId: comp.id, fit, matched, total, craftableNow, score };
}

export interface RankedComp {
  comp: Comp;
  fit: CompFit;
}

/** 依散件契合度排序；沒有散件時依 Tier → 平均名次 */
export function rankComps(comps: readonly Comp[], selected: readonly string[], itemById: ReadonlyMap<string, Item>): RankedComp[] {
  const ranked = comps.map((comp) => ({ comp, fit: scoreComp(comp, selected, itemById) }));
  const byMeta = (a: RankedComp, b: RankedComp) =>
    TIER_BONUS[b.comp.tier] - TIER_BONUS[a.comp.tier] || (a.comp.avgPlacement ?? 9) - (b.comp.avgPlacement ?? 9);
  if (!selected.length) return ranked.sort(byMeta);
  return ranked.sort((a, b) => b.fit.score - a.fit.score || byMeta(a, b));
}

/** 哪些陣容會用到這件成裝（主C/主坦持有者優先） */
export function compsUsingItem(itemId: string, comps: readonly Comp[]): { comp: Comp; unit: CompUnit }[] {
  const out: { comp: Comp; unit: CompUnit }[] = [];
  for (const comp of comps) {
    const unit = comp.champions.find((u) => u.items.includes(itemId));
    if (unit) out.push({ comp, unit });
  }
  const w = (u: CompUnit) => (u.role === 'carry' ? 0 : u.role === 'tank' ? 1 : 2);
  return out.sort((a, b) => w(a.unit) - w(b.unit) || TIER_BONUS[b.comp.tier] - TIER_BONUS[a.comp.tier]);
}
