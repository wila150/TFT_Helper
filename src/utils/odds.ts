/**
 * 商店機率 / 經濟模擬（蒙地卡羅）
 * 預設值：牌庫 30/25/18/10/9；商店機率沿用 Set 18 / 近期通用值；升級經驗 7→8 = 60（Set 19）。
 * Set 19 官方機率公布後可在介面上直接修改。
 */

export const COSTS = [1, 2, 3, 4, 5] as const;

/** 各費用每隻英雄的張數 */
export const DEFAULT_POOL: number[] = [30, 25, 18, 10, 9];

/** 各等級商店機率（%），索引 0–4 = 1–5 費 */
export const DEFAULT_ODDS: Record<number, number[]> = {
  1: [100, 0, 0, 0, 0],
  2: [100, 0, 0, 0, 0],
  3: [75, 25, 0, 0, 0],
  4: [55, 30, 15, 0, 0],
  5: [45, 33, 20, 2, 0],
  6: [30, 40, 25, 5, 0],
  7: [19, 30, 40, 10, 1],
  8: [15, 20, 32, 30, 3],
  9: [10, 17, 25, 33, 15],
  10: [5, 10, 20, 40, 25],
};

/** 從 N 級升到 N+1 級所需經驗 */
export const DEFAULT_XP_TO_NEXT: Record<number, number> = { 2: 2, 3: 6, 4: 10, 5: 20, 6: 36, 7: 60, 8: 68, 9: 68 };

export const ROLL_COST = 2;
export const XP_PER_BUY = 4;
export const XP_BUY_COST = 4;

export interface OddsInput {
  level: number;
  /** 目前等級已有的經驗 */
  xp: number;
  gold: number;
  /** 目標英雄費用 1–5 */
  cost: number;
  /** 自己已擁有的張數（場上 + 備戰席，以 1 星為單位） */
  owned: number;
  /** 想要達到的總張數（2 星 = 3、3 星 = 9） */
  goal: number;
  /** 其他玩家手上的同一隻英雄張數 */
  othersHold: number;
  /** 同費用其他英雄已被拿走的張數（大家手上加總） */
  sameCostTaken: number;
  /** 該費用可在商店出現的英雄數量 */
  distinct: number;
  /** 每次搜牌前保留的金幣（例如保 50 利息） */
  reserve: number;
}

export interface OddsTables {
  odds: Record<number, number[]>;
  pool: number[];
  xpToNext: Record<number, number>;
}

export const DEFAULT_TABLES: OddsTables = { odds: DEFAULT_ODDS, pool: DEFAULT_POOL, xpToNext: DEFAULT_XP_TO_NEXT };

/** 從 level / xp 升到 targetLevel 需要的金幣（以 4 金 = 4 經驗計） */
export function goldToLevel(level: number, xp: number, targetLevel: number, xpToNext: Record<number, number>): number {
  let need = 0;
  for (let l = level; l < targetLevel; l++) need += xpToNext[l] ?? 999;
  need = Math.max(0, need - xp);
  return Math.ceil(need / XP_PER_BUY) * XP_BUY_COST;
}

export interface SimResult {
  level: number;
  levelCost: number;
  /** 達成目標的機率 0–1 */
  pHit: number;
  /** 達成時平均剩餘金幣 */
  avgGoldLeftOnHit: number;
  /** 平均搜牌次數 */
  avgRolls: number;
  /** cumulative[i] = 花費 ≤ i*2 金（i 次搜牌）內達成的機率 */
  cumulative: number[];
  /** 平均找到張數 */
  avgFound: number;
  feasible: boolean;
}

/** 單一方案的蒙地卡羅模擬 */
export function simulate(input: OddsInput, targetLevel: number, tables: OddsTables = DEFAULT_TABLES, runs = 20000): SimResult {
  const levelCost = goldToLevel(input.level, input.xp, targetLevel, tables.xpToNext);
  const startGold = input.gold - levelCost;
  const ci = input.cost - 1;
  const odds = tables.odds[targetLevel] ?? tables.odds[10];
  const tierP = (odds[ci] ?? 0) / 100;
  const copies = tables.pool[ci] ?? 10;
  const need = Math.max(0, input.goal - input.owned);
  const maxRolls = Math.max(0, Math.floor((startGold - input.reserve) / ROLL_COST));
  const cumulativeHits = new Array(maxRolls + 1).fill(0);

  const base = {
    level: targetLevel,
    levelCost,
    feasible: startGold >= 0,
  };
  if (startGold < 0) return { ...base, pHit: 0, avgGoldLeftOnHit: 0, avgRolls: 0, cumulative: [0], avgFound: 0 };
  if (need === 0) return { ...base, pHit: 1, avgGoldLeftOnHit: startGold, avgRolls: 0, cumulative: [1], avgFound: 0 };

  const targetRemaining0 = Math.max(0, copies - input.owned - input.othersHold);
  const tierTotal0 = Math.max(targetRemaining0, input.distinct * copies - input.owned - input.othersHold - input.sameCostTaken);

  let hits = 0;
  let goldLeftSum = 0;
  let rollsSum = 0;
  let foundSum = 0;
  for (let r = 0; r < runs; r++) {
    let gold = startGold;
    let target = targetRemaining0;
    let tier = tierTotal0;
    let found = 0;
    let rolls = 0;
    let done = false;
    while (!done && gold - input.reserve >= ROLL_COST) {
      gold -= ROLL_COST;
      rolls++;
      for (let slot = 0; slot < 5; slot++) {
        if (Math.random() >= tierP || tier <= 0) continue;
        if (Math.random() < target / tier) {
          if (gold >= input.cost) {
            gold -= input.cost;
            found++;
            target--;
            tier--;
            if (found >= need) {
              done = true;
              break;
            }
          }
        }
      }
    }
    foundSum += found;
    rollsSum += rolls;
    if (done) {
      hits++;
      goldLeftSum += gold;
      if (rolls <= maxRolls) cumulativeHits[rolls]++;
    }
  }
  const cumulative: number[] = [];
  let acc = 0;
  for (let i = 0; i <= maxRolls; i++) {
    acc += cumulativeHits[i];
    cumulative.push(acc / runs);
  }
  return {
    ...base,
    pHit: hits / runs,
    avgGoldLeftOnHit: hits ? goldLeftSum / hits : 0,
    avgRolls: rollsSum / runs,
    cumulative,
    avgFound: foundSum / runs,
  };
}

/** 比較「維持等級 / 升 1 級 / 升 2 級」再搜牌的結果 */
export function compareLevelPlans(input: OddsInput, tables: OddsTables = DEFAULT_TABLES, runs = 20000): SimResult[] {
  const plans = [input.level, input.level + 1, input.level + 2].filter((l) => l <= 10);
  return plans.map((l) => simulate(input, l, tables, runs));
}

/** 單一次商店中出現目標英雄至少一張的機率（給參考用） */
export function perShopChance(input: OddsInput, level: number, tables: OddsTables = DEFAULT_TABLES): number {
  const ci = input.cost - 1;
  const tierP = ((tables.odds[level] ?? tables.odds[10])[ci] ?? 0) / 100;
  const copies = tables.pool[ci] ?? 10;
  const target = Math.max(0, copies - input.owned - input.othersHold);
  const tier = Math.max(target, input.distinct * copies - input.owned - input.othersHold - input.sameCostTaken);
  if (!tier) return 0;
  const pSlot = tierP * (target / tier);
  return 1 - Math.pow(1 - pSlot, 5);
}
