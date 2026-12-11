/**
 * 解鎖條件解析與進度判斷（依目前棋盤）
 * 只能判斷「棋盤狀態」類條件；擊殺、搜牌、施法次數等遊戲事件標示為需自行確認。
 */
import type { BoardUnit, Champion, Comp, Item, Trait } from '../types';
import { computeTraits } from './predict';

export type CondStatus = 'done' | 'todo' | 'manual';

export interface UnlockCond {
  text: string;
  status: CondStatus;
  /** 進度，例如 3 / 4 */
  progress?: { have: number; need: number };
  /** 可以幫助達成的英雄（尚未在棋盤上、不需解鎖、費用低優先） */
  helpers?: Champion[];
  note?: string;
}

export interface UnlockInfo {
  champion: Champion;
  conds: UnlockCond[];
  /** 0–1 */
  score: number;
  ready: boolean;
  comps: Comp[];
}

interface Ctx {
  board: readonly BoardUnit[];
  level: number;
  champions: readonly Champion[];
  championById: ReadonlyMap<string, Champion>;
  traitByName: ReadonlyMap<string, Trait>;
  itemById: ReadonlyMap<string, Item>;
}

/** 從文字中找出所有已知羈絆名稱（長的優先，避免部分比對） */
function traitsIn(text: string, traitNames: string[]): string[] {
  const found: string[] = [];
  let rest = text;
  for (const t of traitNames) {
    if (rest.includes(t)) {
      found.push(t);
      rest = rest.split(t).join('　');
    }
  }
  return found;
}

function uniqueUnits(board: readonly BoardUnit[]) {
  const m = new Map<string, BoardUnit>();
  for (const u of board) {
    const prev = m.get(u.id);
    if (!prev || u.star > prev.star) m.set(u.id, u);
  }
  return [...m.values()];
}

function helpersFor(traits: string[], ctx: Ctx, exclude: Set<string>) {
  return ctx.champions
    .filter((c) => !c.unlock && c.cost <= 5 && !exclude.has(c.id) && c.traits.some((t) => traits.includes(t)))
    .sort((a, b) => a.cost - b.cost)
    .slice(0, 4);
}

export function evalCondition(text: string, ctx: Ctx): UnlockCond {
  const t = text.replace(/[。．]$/, '').trim();
  const traitNames = [...ctx.traitByName.keys()].sort((a, b) => b.length - a.length);
  const units = uniqueUnits(ctx.board);
  const onBoard = new Set(units.map((u) => u.id));
  const champ = (u: BoardUnit) => ctx.championById.get(u.id);

  // 1. 解鎖等級：7
  let m = t.match(/解鎖等級[：:]\s*(\d+)/);
  if (m) {
    const need = Number(m[1]);
    return { text, status: ctx.level >= need ? 'done' : 'todo', progress: { have: ctx.level, need } };
  }

  // 2. N 個不重複星等的 X 或 Y（加總星數）
  m = t.match(/(\d+)\s*(?:個|位|名)?不重複星等的(.+)/);
  if (m) {
    const need = Number(m[1]);
    const trs = traitsIn(m[2], traitNames);
    const have = units.filter((u) => champ(u)?.traits.some((x) => trs.includes(x))).reduce((s, u) => s + u.star, 0);
    return {
      text,
      status: have >= need ? 'done' : 'todo',
      progress: { have, need },
      helpers: have >= need ? undefined : helpersFor(trs, ctx, onBoard),
      note: trs.length ? `計算棋盤上 ${trs.join(' / ')} 英雄的星數加總（同一隻只算一次）` : undefined,
    };
  }

  // 3. N 名不同的 X 或 Y 英雄
  m = t.match(/(\d+)\s*(?:名|位|個)不同的(.+?)英雄/);
  if (m) {
    const need = Number(m[1]);
    const trs = traitsIn(m[2], traitNames);
    const have = units.filter((u) => champ(u)?.traits.some((x) => trs.includes(x))).length;
    return { text, status: have >= need ? 'done' : 'todo', progress: { have, need }, helpers: have >= need ? undefined : helpersFor(trs, ctx, onBoard) };
  }

  // 4. 裝備 N 件道具的 S 星 某英雄 / 持有 N 件道具的 S 星 某英雄
  m = t.match(/(?:裝備|持有)(\d+)件道具的(\d)星(.+)/);
  if (m) {
    const n = Number(m[1]);
    const star = Number(m[2]);
    const name = m[3].trim();
    const u = units.find((x) => champ(x)?.name === name);
    const ok = !!u && u.star >= star && u.items.length >= n;
    return { text, status: ok ? 'done' : 'todo', note: u ? `目前 ${u.star}★、${u.items.length} 件裝備` : `${name} 不在棋盤上` };
  }

  // 5. 裝備 N 件道具的 X 英雄 / 為 X 英雄裝備 N 件道具 / X 英雄裝備 N 件道具
  m = t.match(/裝備(\d+)件道具的(.+?)英雄/) ?? t.match(/(?:為)?(.+?)英雄裝備(\d+)件道具/);
  if (m) {
    const first = /^\d+$/.test(m[1]);
    const n = Number(first ? m[1] : m[2]);
    const trs = traitsIn(first ? m[2] : m[1], traitNames);
    const best = Math.max(0, ...units.filter((u) => champ(u)?.traits.some((x) => trs.includes(x))).map((u) => u.items.length));
    return { text, status: best >= n ? 'done' : 'todo', progress: { have: best, need: n }, helpers: best ? undefined : helpersFor(trs, ctx, onBoard) };
  }

  // 6. 2星 A 或 B
  m = t.match(/^(\d)星(.+)$/);
  if (m) {
    const star = Number(m[1]);
    const names = m[2].split('或').map((x) => x.trim());
    const u = units.find((x) => names.includes(champ(x)?.name ?? '') && x.star >= star);
    return { text, status: u ? 'done' : 'todo' };
  }

  // 7. 啟動 N 項以上非唯一特性
  m = t.match(/啟動(\d+)項以上非唯一特性/);
  if (m) {
    const need = Number(m[1]);
    const active = computeTraits(ctx.board, ctx.championById, ctx.traitByName, ctx.itemById).filter(
      (a) => a.levelIndex >= 0 && (a.trait.levels.length > 1 || (a.trait.levels[0]?.count ?? 1) > 1),
    ).length;
    return { text, status: active >= need ? 'done' : 'todo', progress: { have: active, need } };
  }

  // 8. 前 2 排只部署 1 位英雄
  m = t.match(/前(\d)排只部署(\d+)位英雄/);
  if (m) {
    const rows = Number(m[1]);
    const n = Number(m[2]);
    const cnt = ctx.board.filter((u) => u.row < rows).length;
    return { text, status: cnt === n ? 'done' : 'todo', progress: { have: cnt, need: n }, note: '站位條件：前排只留一隻' };
  }

  // 9. 裝備鎖子甲給法師或射手（簡單判斷：任何遠程英雄身上有含鎖子甲的裝備）
  if (/鎖子甲/.test(t)) {
    const ok = units.some((u) => (champ(u)?.range ?? 1) > 1 && u.items.some((i) => ctx.itemById.get(i)?.composition.some((c) => /ChainVest/.test(c))));
    return { text, status: ok ? 'done' : 'manual', note: '把含鎖子甲的裝備給遠程英雄（工具以射程判斷法師 / 射手）' };
  }

  // 10. 需要某英雄在場（例如剎雅）
  const needChamp = ctx.champions.find((c) => t.includes(c.name) && /場上|部署|派出/.test(t));
  if (needChamp) {
    const has = onBoard.has(needChamp.id);
    return { text, status: 'manual', note: `需要 ${needChamp.name} 在場上（${has ? '目前已在場' : '目前不在場'}），其餘條件是遊戲事件` };
  }

  return { text, status: 'manual', note: '遊戲內事件（擊殺、搜牌、施法、傷害、金錢等），工具無法判斷' };
}

export function analyzeUnlocks(ctx: Ctx, comps: readonly Comp[]): UnlockInfo[] {
  return ctx.champions
    .filter((c) => c.unlock?.length)
    .map((c) => {
      const conds = c.unlock!.map((u) => evalCondition(u, ctx));
      const checkable = conds.filter((x) => x.status !== 'manual');
      const score = checkable.length
        ? checkable.reduce((s, x) => s + (x.status === 'done' ? 1 : x.progress ? Math.min(0.95, x.progress.have / Math.max(1, x.progress.need)) : 0), 0) / checkable.length
        : 0;
      const ready = conds.length > 0 && conds.every((x) => x.status === 'done');
      const used = comps.filter((comp) => comp.champions.some((u) => u.id === c.id));
      return { champion: c, conds, score, ready, comps: used };
    })
    .sort((a, b) => Number(b.ready) - Number(a.ready) || b.score - a.score || b.comps.length - a.comps.length);
}
