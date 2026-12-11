/**
 * 名次 / 強度預測：以 OP.GG 陣容數據做相似度加權的統計推估（非保證）
 */
import type { BoardUnit, Champion, Comp, CompUnit, Item, Trait } from '../types';

// ───────────────────────── 羈絆 ─────────────────────────
export interface ActiveTrait {
  trait: Trait;
  count: number;
  /** 已達到的階級（-1 = 未啟動） */
  levelIndex: number;
  /** 下一階需要的數量 */
  next: number | null;
  style: number;
}

export function computeTraits(
  board: readonly BoardUnit[],
  championById: ReadonlyMap<string, Champion>,
  traitByName: ReadonlyMap<string, Trait>,
  itemById?: ReadonlyMap<string, Item>,
): ActiveTrait[] {
  const counts = new Map<string, number>();
  const seen = new Set<string>();
  for (const u of board) {
    if (seen.has(u.id)) continue; // 同一隻英雄只算一次
    seen.add(u.id);
    for (const t of championById.get(u.id)?.traits ?? []) counts.set(t, (counts.get(t) ?? 0) + 1);
  }
  // 紋章：裝備者獲得該羈絆（以名稱比對「XX徽章 / 紋章」）
  if (itemById) {
    for (const u of board) {
      const own = new Set(championById.get(u.id)?.traits ?? []);
      for (const id of u.items) {
        const it = itemById.get(id);
        if (!it?.isEmblem) continue;
        const name = it.name.replace(/(徽章|紋章)$/, '');
        const trait = [...traitByName.values()].find((t) => t.name === name || name.includes(t.name) || t.name.includes(name));
        if (trait && !own.has(trait.name)) {
          counts.set(trait.name, (counts.get(trait.name) ?? 0) + 1);
          own.add(trait.name);
        }
      }
    }
  }
  const out: ActiveTrait[] = [];
  for (const [name, count] of counts) {
    const trait = traitByName.get(name);
    if (!trait) continue;
    const levels = trait.levels;
    let levelIndex = -1;
    levels.forEach((l, i) => count >= l.count && (levelIndex = i));
    const next = levels.find((l) => l.count > count)?.count ?? null;
    out.push({ trait, count, levelIndex, next, style: levelIndex >= 0 ? levels[levelIndex].style : 0 });
  }
  return out.sort((a, b) => b.style - a.style || b.count - a.count || a.trait.name.localeCompare(b.trait.name, 'zh-Hant'));
}

// ───────────────────────── 相似度 ─────────────────────────
const unitWeight = (u: CompUnit) => (u.role === 'carry' ? 3 : u.role === 'tank' ? 2 : 1);

export interface CompMatch {
  comp: Comp;
  /** 0–1 */
  similarity: number;
  /** 0–1：棋子完成度（含星級） */
  completeness: number;
  missingUnits: CompUnit[];
  missingItems: { unit: CompUnit; itemId: string }[];
  /** 根據完成度調整後的預估名次 */
  adjusted: number;
}

export function matchComp(board: readonly BoardUnit[], comp: Comp): CompMatch {
  const mine = new Map(board.map((u) => [u.id, u]));
  let total = 0;
  let got = 0;
  let starGot = 0;
  let itemTotal = 0;
  let itemGot = 0;
  const missingUnits: CompUnit[] = [];
  const missingItems: { unit: CompUnit; itemId: string }[] = [];
  for (const cu of comp.champions) {
    const w = unitWeight(cu);
    total += w;
    const m = mine.get(cu.id);
    if (!m) {
      missingUnits.push(cu);
    } else {
      got += w;
      const want = cu.star ?? 2;
      starGot += w * Math.min(1, m.star / want);
    }
    if (cu.role === 'carry' || cu.role === 'tank') {
      const have = [...(m?.items ?? [])];
      for (const it of cu.items) {
        itemTotal++;
        const idx = have.indexOf(it);
        if (idx >= 0) {
          itemGot++;
          have.splice(idx, 1);
        } else missingItems.push({ unit: cu, itemId: it });
      }
    }
  }
  // 棋盤上不屬於這套陣容的棋子會稍微稀釋相似度
  const extras = board.filter((u) => !comp.champions.some((c) => c.id === u.id)).length;
  const unitScore = total ? got / (total + extras * 0.5) : 0;
  const itemScore = itemTotal ? itemGot / itemTotal : unitScore;
  const similarity = 0.75 * unitScore + 0.25 * itemScore;
  const completeness = total ? 0.7 * (starGot / total) + 0.3 * itemScore : 0;
  const base = comp.avgPlacement ?? 4.5;
  // 完成度 0 時視為比平均差 2.2 名，完成度 1 時即 OP.GG 平均
  const adjusted = Math.min(8, Math.max(1, base + (1 - completeness) * 2.2));
  return { comp, similarity, completeness, missingUnits, missingItems, adjusted };
}

export interface Prediction {
  /** 預估平均名次 1–8 */
  placement: number;
  /** 預估前四機率 0–1 */
  top4: number;
  /** 0–1：最佳相似度，代表這個預測可信的程度 */
  confidence: number;
  matches: CompMatch[];
}

export function predict(board: readonly BoardUnit[], comps: readonly Comp[]): Prediction {
  if (!board.length || !comps.length) return { placement: 6.5, top4: 0.15, confidence: 0, matches: [] };
  const matches = comps.map((c) => matchComp(board, c)).sort((a, b) => b.similarity - a.similarity);
  const top = matches.slice(0, 5).filter((m) => m.similarity > 0);
  const best = top[0]?.similarity ?? 0;
  if (!top.length || best < 0.08) {
    return { placement: 6.3, top4: 0.2, confidence: best, matches: matches.slice(0, 5) };
  }
  let wsum = 0;
  let psum = 0;
  let t4sum = 0;
  for (const m of top) {
    const w = m.similarity ** 10;
    wsum += w;
    psum += w * m.adjusted;
    const t4 = m.comp.top4Rate ?? 0.5;
    t4sum += w * Math.max(0.05, t4 - (1 - m.completeness) * 0.3);
  }
  // 相似度低時往「沒成型的平均名次 6」拉回
  const raw = psum / wsum;
  const placement = raw * best + 6 * (1 - best);
  const top4 = (t4sum / wsum) * best + 0.25 * (1 - best);
  return { placement: Math.round(placement * 100) / 100, top4, confidence: best, matches: matches.slice(0, 5) };
}

// ───────────────────────── 改善選項 ─────────────────────────
export interface ImproveOption {
  kind: 'addUnit' | 'addItem' | 'starUp' | 'swap';
  label: string;
  detail: string;
  /** 套用後的棋盤 */
  board: BoardUnit[];
  placement: number;
  delta: number;
}

function firstEmptyCell(board: readonly BoardUnit[], preferBack: boolean): { row: number; col: number } | null {
  const taken = new Set(board.map((u) => `${u.row},${u.col}`));
  const rows = preferBack ? [3, 2, 1, 0] : [0, 1, 2, 3];
  for (const r of rows) for (const c of [3, 2, 4, 1, 5, 0, 6]) if (!taken.has(`${r},${c}`)) return { row: r, col: c };
  return null;
}

/**
 * 列出數個可能的改善方向與各自的預估名次（由玩家自行選擇，不直接下指令）
 * @param maxUnits 目前人口上限（等級）
 */
export function improveOptions(
  board: readonly BoardUnit[],
  comps: readonly Comp[],
  championById: ReadonlyMap<string, Champion>,
  itemById: ReadonlyMap<string, Item>,
  maxUnits: number,
): ImproveOption[] {
  const base = predict(board, comps);
  const name = (id: string) => championById.get(id)?.name ?? id;
  const opts: ImproveOption[] = [];
  const targets = base.matches.slice(0, 2);
  const full = board.length >= maxUnits;
  // 最不重要的棋子（不在最相近陣容裡、費用最低）
  const bestComp = targets[0]?.comp;
  const weakest = [...board]
    .filter((u) => !bestComp?.champions.some((c) => c.id === u.id))
    .sort((a, b) => (championById.get(a.id)?.cost ?? 0) - (championById.get(b.id)?.cost ?? 0))[0];

  for (const m of targets) {
    for (const cu of m.missingUnits.slice(0, 4)) {
      const champ = championById.get(cu.id);
      if (!full) {
        const cell = firstEmptyCell(board, (champ?.range ?? 1) > 1);
        if (!cell) continue;
        const nb = [...board, { id: cu.id, star: 1, items: [], ...cell }];
        opts.push({ kind: 'addUnit', label: `加入 ${name(cu.id)}`, detail: `往「${m.comp.name}」靠攏`, board: nb, placement: 0, delta: 0 });
      } else if (weakest) {
        const nb = board.map((u) => (u === weakest ? { ...u, id: cu.id, star: 1, items: u.items } : u));
        opts.push({ kind: 'swap', label: `${name(weakest.id)} → ${name(cu.id)}`, detail: `人口已滿，替換以靠攏「${m.comp.name}」`, board: nb, placement: 0, delta: 0 });
      }
    }
    for (const mi of m.missingItems.slice(0, 3)) {
      const holder = board.find((u) => u.id === mi.unit.id);
      if (!holder || holder.items.length >= 3) continue;
      const nb = board.map((u) => (u === holder ? { ...u, items: [...u.items, mi.itemId] } : u));
      opts.push({
        kind: 'addItem',
        label: `${name(holder.id)} 裝上 ${itemById.get(mi.itemId)?.name ?? mi.itemId}`,
        detail: `「${m.comp.name}」的核心裝`,
        board: nb,
        placement: 0,
        delta: 0,
      });
    }
  }
  for (const u of board) {
    if (u.star >= 3) continue;
    const inComp = bestComp?.champions.find((c) => c.id === u.id);
    if (!inComp?.role) continue;
    const nb = board.map((x) => (x === u ? { ...x, star: x.star + 1 } : x));
    opts.push({ kind: 'starUp', label: `${name(u.id)} 升到 ${u.star + 1} 星`, detail: inComp.role === 'carry' ? '主C 升星' : '主坦升星', board: nb, placement: 0, delta: 0 });
  }

  const seen = new Set<string>();
  return opts
    .filter((o) => (seen.has(o.label) ? false : (seen.add(o.label), true)))
    .map((o) => {
      const p = predict(o.board, comps).placement;
      return { ...o, placement: p, delta: Math.round((base.placement - p) * 100) / 100 };
    })
    .filter((o) => o.delta > 0.01)
    .sort((a, b) => b.delta - a.delta)
    .slice(0, 4);
}

/** 把 OP.GG 陣容轉成可編輯的棋盤 */
export function compToBoard(comp: Comp): BoardUnit[] {
  return comp.champions
    .filter((u) => u.row != null && u.col != null)
    .map((u) => ({ id: u.id, star: u.star ?? 2, items: [...u.items], row: u.row as number, col: u.col as number }));
}
