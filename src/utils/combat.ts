/**
 * 近似戰鬥模擬
 * 有算：基礎數值、星級成長、裝備屬性、普攻 / 暴擊、護甲魔抗減傷、魔力與技能主要傷害、移動、吸血。
 * 羈絆：只以「通用加成」估算（每達到一階，該羈絆成員 +8% 攻擊 / 魔攻、+6% 生命）。
 * 沒算：羈絆實際效果、裝備特效、技能的控場 / 範圍 / 護盾、強化。結果用於「比較」而非精準重現。
 */
import type { BoardUnit, Champion, Item, Trait } from '../types';
import { computeTraits } from './predict';

const ROWS = 8;
const COLS = 7;
const DT = 0.1;
const MAX_TIME = 45;
const MOVE_TIME = 0.55;
const HP_MULT = [1, 1.8, 3.24];
/** 整體傷害校正（補償沒算到的羈絆、裝備特效、魔力回復），讓平均戰鬥時間接近實際的 20–30 秒 */
export const DAMAGE_SCALE = 1.6;
/** 延長賽：超過此秒數後，每秒傷害再 +20% */
const OVERTIME_START = 22;
const AD_MULT = [1, 1.5, 2.25];

export interface Fighter {
  uid: number;
  side: 0 | 1;
  id: string;
  name: string;
  star: number;
  x: number;
  y: number;
  maxHp: number;
  hp: number;
  ad: number;
  ap: number;
  as: number;
  armor: number;
  mr: number;
  range: number;
  mana: number;
  maxMana: number;
  crit: number;
  critMult: number;
  omnivamp: number;
  dmgAmp: number;
  durability: number;
  ability: Champion['ability'];
  atkTimer: number;
  moveTimer: number;
  target: Fighter | null;
  dealt: number;
  taken: number;
  casts: number;
  alive: boolean;
}

export function buildFighter(
  u: BoardUnit,
  side: 0 | 1,
  uid: number,
  championById: ReadonlyMap<string, Champion>,
  itemById: ReadonlyMap<string, Item>,
): Fighter | null {
  const c = championById.get(u.id);
  if (!c) return null;
  const st = c.stats ?? { hp: 600, ad: 50, as: 0.7, armor: 30, mr: 30, mana: 60, initialMana: 0, crit: 0.25, critMult: 1.4 };
  const si = Math.min(3, Math.max(1, u.star)) - 1;
  const bonus = { ad: 0, ap: 0, as: 0, hp: 0, armor: 0, mr: 0, crit: 0, mana: 0, omnivamp: 0, dmgAmp: 0, durability: 0 };
  for (const id of u.items) {
    const s = itemById.get(id)?.stats ?? {};
    for (const k of Object.keys(bonus) as (keyof typeof bonus)[]) bonus[k] += s[k] ?? 0;
  }
  // 玩家棋盤 row 0 = 前排；全域 y：敵方 0–3（3 為前排），我方 4–7（4 為前排）
  const y = side === 0 ? 4 + u.row : 3 - u.row;
  const x = side === 0 ? u.col : COLS - 1 - u.col;
  const maxHp = st.hp * HP_MULT[si] + bonus.hp;
  return {
    uid,
    side,
    id: u.id,
    name: c.name,
    star: si + 1,
    x,
    y,
    maxHp,
    hp: maxHp,
    ad: st.ad * AD_MULT[si] * (1 + bonus.ad / 100),
    ap: 100 + bonus.ap,
    as: Math.min(5, st.as * (1 + bonus.as / 100)),
    armor: st.armor + bonus.armor,
    mr: st.mr + bonus.mr,
    range: Math.max(1, c.range || 1),
    mana: st.initialMana + bonus.mana,
    maxMana: st.mana > 0 ? Math.max(30, st.mana) : 0,
    crit: Math.min(1, st.crit + bonus.crit / 100),
    critMult: st.critMult,
    omnivamp: bonus.omnivamp / 100,
    dmgAmp: bonus.dmgAmp / 100,
    durability: Math.min(0.6, bonus.durability / 100),
    ability: c.ability ?? null,
    atkTimer: 0,
    moveTimer: 0,
    target: null,
    dealt: 0,
    taken: 0,
    casts: 0,
    alive: true,
  };
}

// odd-r 六角座標 → cube 距離
function toCube(x: number, y: number) {
  const q = x - (y - (y & 1)) / 2;
  return { q, r: y, s: -q - y };
}
export function hexDist(a: { x: number; y: number }, b: { x: number; y: number }) {
  const A = toCube(a.x, a.y);
  const B = toCube(b.x, b.y);
  return Math.max(Math.abs(A.q - B.q), Math.abs(A.r - B.r), Math.abs(A.s - B.s));
}
function neighbors(x: number, y: number): [number, number][] {
  const odd = y & 1;
  const d = odd
    ? [[1, 0], [-1, 0], [0, -1], [1, -1], [0, 1], [1, 1]]
    : [[1, 0], [-1, 0], [-1, -1], [0, -1], [-1, 1], [0, 1]];
  return d.map(([dx, dy]) => [x + dx, y + dy] as [number, number]).filter(([nx, ny]) => nx >= 0 && nx < COLS && ny >= 0 && ny < ROWS);
}

let clock = 0;

function dealDamage(src: Fighter, dst: Fighter, raw: number, type: 'phys' | 'magic') {
  const resist = type === 'phys' ? dst.armor : dst.mr;
  const overtime = 1 + Math.max(0, clock - OVERTIME_START) * 0.2;
  const mitigated = raw * DAMAGE_SCALE * overtime * (100 / (100 + Math.max(0, resist))) * (1 + src.dmgAmp) * (1 - dst.durability);
  const dmg = Math.min(dst.hp, mitigated);
  dst.hp -= mitigated;
  dst.taken += dmg;
  src.dealt += dmg;
  if (src.omnivamp) src.hp = Math.min(src.maxHp, src.hp + mitigated * src.omnivamp);
  if (dst.maxMana > 0) dst.mana += Math.min(42.5, raw * 0.01 + mitigated * 0.03);
  if (dst.hp <= 0) dst.alive = false;
}

export interface BattleResult {
  winner: 0 | 1 | -1;
  time: number;
  fighters: Fighter[];
  /** 0–1 剩餘血量比例 */
  hpLeft: [number, number];
}

/** 依啟動羈絆計算每隻英雄的通用加成倍率 */
export function traitMultipliers(
  board: readonly BoardUnit[],
  championById: ReadonlyMap<string, Champion>,
  traitByName: ReadonlyMap<string, Trait>,
  itemById: ReadonlyMap<string, Item>,
): Map<string, { dmg: number; hp: number }> {
  const active = computeTraits(board, championById, traitByName, itemById).filter((t) => t.levelIndex >= 0);
  const out = new Map<string, { dmg: number; hp: number }>();
  for (const u of board) {
    const own = new Set(championById.get(u.id)?.traits ?? []);
    let tiers = 0;
    for (const a of active) if (own.has(a.trait.name)) tiers += a.levelIndex + 1;
    out.set(u.id, { dmg: 1 + 0.08 * tiers, hp: 1 + 0.06 * tiers });
  }
  return out;
}

export function battle(
  mine: readonly BoardUnit[],
  enemy: readonly BoardUnit[],
  championById: ReadonlyMap<string, Champion>,
  itemById: ReadonlyMap<string, Item>,
  traitByName?: ReadonlyMap<string, Trait>,
): BattleResult {
  let uid = 0;
  const fs: Fighter[] = [];
  const sides: [readonly BoardUnit[], 0 | 1][] = [
    [mine, 0],
    [enemy, 1],
  ];
  for (const [board, side] of sides) {
    const mult = traitByName ? traitMultipliers(board, championById, traitByName, itemById) : null;
    for (const u of board) {
      const f = buildFighter(u, side, uid++, championById, itemById);
      if (!f) continue;
      const m = mult?.get(u.id);
      if (m) {
        f.ad *= m.dmg;
        f.ap *= m.dmg;
        f.maxHp *= m.hp;
        f.hp = f.maxHp;
      }
      fs.push(f);
    }
  }
  // 每場給一點隨機的出手時間差
  fs.forEach((f) => (f.atkTimer = Math.random() * 0.3));
  const occupied = new Map<string, Fighter>();
  fs.forEach((f) => occupied.set(`${f.x},${f.y}`, f));

  let t = 0;
  for (; t < MAX_TIME; t += DT) {
    clock = t;
    const alive0 = fs.some((f) => f.alive && f.side === 0);
    const alive1 = fs.some((f) => f.alive && f.side === 1);
    if (!alive0 || !alive1) break;
    for (const f of fs) {
      if (!f.alive) continue;
      if (!f.target?.alive) {
        let best: Fighter | null = null;
        let bd = Infinity;
        for (const e of fs) {
          if (!e.alive || e.side === f.side) continue;
          const d = hexDist(f, e) + Math.random() * 0.01;
          if (d < bd) {
            bd = d;
            best = e;
          }
        }
        f.target = best;
      }
      const tg = f.target;
      if (!tg) continue;
      const dist = hexDist(f, tg);
      if (dist <= f.range) {
        f.atkTimer += DT;
        // 施法
        if (f.maxMana > 0 && f.mana >= f.maxMana) {
          f.mana = 0;
          f.casts++;
          const dmg = f.ability?.damage;
          if (dmg) {
            const v = dmg.values[f.star - 1] ?? dmg.values[0];
            if (dmg.kind === 'ap') dealDamage(f, tg, (v * f.ap) / 100, 'magic');
            else if (dmg.kind === 'adPct') dealDamage(f, tg, (v / 100) * f.ad, 'phys');
            else dealDamage(f, tg, v + f.ad * 0.2, 'phys');
          }
          continue;
        }
        if (f.atkTimer >= 1 / f.as) {
          f.atkTimer = 0;
          const isCrit = Math.random() < f.crit;
          dealDamage(f, tg, f.ad * (isCrit ? f.critMult : 1), 'phys');
          if (f.maxMana > 0) f.mana += 10;
          if (!tg.alive) occupied.delete(`${tg.x},${tg.y}`);
        }
      } else {
        f.moveTimer += DT;
        if (f.moveTimer >= MOVE_TIME) {
          f.moveTimer = 0;
          let bestCell: [number, number] | null = null;
          let bd = dist;
          for (const [nx, ny] of neighbors(f.x, f.y)) {
            const occ = occupied.get(`${nx},${ny}`);
            if (occ && occ.alive) continue;
            const d = hexDist({ x: nx, y: ny }, tg);
            if (d < bd) {
              bd = d;
              bestCell = [nx, ny];
            }
          }
          if (bestCell) {
            occupied.delete(`${f.x},${f.y}`);
            [f.x, f.y] = bestCell;
            occupied.set(`${f.x},${f.y}`, f);
          }
        }
      }
    }
  }
  const hpRatio = (side: 0 | 1) => {
    const all = fs.filter((f) => f.side === side);
    const max = all.reduce((s, f) => s + f.maxHp, 0) || 1;
    return all.reduce((s, f) => s + (f.alive ? Math.max(0, f.hp) : 0), 0) / max;
  };
  const h0 = hpRatio(0);
  const h1 = hpRatio(1);
  const a0 = fs.some((f) => f.alive && f.side === 0);
  const a1 = fs.some((f) => f.alive && f.side === 1);
  const winner: 0 | 1 | -1 = a0 && !a1 ? 0 : a1 && !a0 ? 1 : h0 > h1 ? 0 : h1 > h0 ? 1 : -1;
  return { winner, time: Math.min(t, MAX_TIME), fighters: fs, hpLeft: [h0, h1] };
}

export interface BattleSummary {
  runs: number;
  winRate: number;
  drawRate: number;
  avgTime: number;
  avgHpLeftWin: number;
  /** 我方每隻英雄平均輸出 / 承傷 / 存活率 */
  units: { id: string; name: string; star: number; dealt: number; taken: number; survive: number; casts: number }[];
  enemyUnits: { id: string; name: string; dealt: number }[];
}

export function simulateMany(
  mine: readonly BoardUnit[],
  enemy: readonly BoardUnit[],
  championById: ReadonlyMap<string, Champion>,
  itemById: ReadonlyMap<string, Item>,
  runs = 200,
  traitByName?: ReadonlyMap<string, Trait>,
): BattleSummary {
  let wins = 0;
  let draws = 0;
  let time = 0;
  let hpWin = 0;
  const agg = new Map<number, { id: string; name: string; star: number; dealt: number; taken: number; survive: number; casts: number }>();
  const eagg = new Map<number, { id: string; name: string; dealt: number }>();
  for (let r = 0; r < runs; r++) {
    const res = battle(mine, enemy, championById, itemById, traitByName);
    if (res.winner === 0) {
      wins++;
      hpWin += res.hpLeft[0];
    } else if (res.winner === -1) draws++;
    time += res.time;
    res.fighters.forEach((f, idx) => {
      if (f.side === 0) {
        const a = agg.get(idx) ?? { id: f.id, name: f.name, star: f.star, dealt: 0, taken: 0, survive: 0, casts: 0 };
        a.dealt += f.dealt;
        a.taken += f.taken;
        a.survive += f.alive ? 1 : 0;
        a.casts += f.casts;
        agg.set(idx, a);
      } else {
        const e = eagg.get(idx) ?? { id: f.id, name: f.name, dealt: 0 };
        e.dealt += f.dealt;
        eagg.set(idx, e);
      }
    });
  }
  const avg = <T extends Record<string, unknown>>(o: T, keys: (keyof T)[]) => {
    const c = { ...o };
    for (const k of keys) (c[k] as number) = (o[k] as number) / runs;
    return c;
  };
  return {
    runs,
    winRate: wins / runs,
    drawRate: draws / runs,
    avgTime: time / runs,
    avgHpLeftWin: wins ? hpWin / wins : 0,
    units: [...agg.values()].map((a) => avg(a, ['dealt', 'taken', 'survive', 'casts'])).sort((a, b) => b.dealt - a.dealt),
    enemyUnits: [...eagg.values()].map((e) => avg(e, ['dealt'])).sort((a, b) => b.dealt - a.dealt),
  };
}
