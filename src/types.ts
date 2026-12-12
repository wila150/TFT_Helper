export type ChampionRole = 'tank' | 'fighter' | 'carry';

export interface ChampionStats {
  hp: number;
  ad: number;
  as: number;
  armor: number;
  mr: number;
  mana: number;
  initialMana: number;
  crit: number;
  critMult: number;
}

export interface Ability {
  name: string;
  desc: string;
  /** 各星級技能數值；kind: ap = 魔法傷害（乘魔攻）、ad = 物理傷害、adPct = 攻擊力百分比 */
  damage: { values: number[]; kind: 'ap' | 'ad' | 'adPct' } | null;
}

export interface Champion {
  id: string;
  name: string;
  cost: number;
  traits: string[];
  role: ChampionRole;
  range: number;
  icon: string;
  stats?: ChampionStats | null;
  ability?: Ability | null;
  /** 解鎖條件；null 代表可直接在商店抽到 */
  unlock?: string[] | null;
}

export interface TraitLevel {
  count: number;
  style: number;
  desc: string;
}

export interface Trait {
  id: string;
  name: string;
  desc: string;
  icon: string;
  levels: TraitLevel[];
}

export interface TraitsFile {
  updatedAt: string | null;
  traits: Trait[];
}

/** 裝備屬性：ad / as / crit / omnivamp / dmgAmp / durability 為百分比 */
export type ItemStats = Partial<Record<'ad' | 'ap' | 'as' | 'hp' | 'armor' | 'mr' | 'crit' | 'mana' | 'omnivamp' | 'dmgAmp' | 'durability', number>>;

export interface Item {
  id: string;
  name: string;
  desc: string;
  icon: string;
  /** 成裝的兩個散件 apiName；散件為空陣列 */
  composition: string[];
  isComponent: boolean;
  isEmblem: boolean;
  stats?: ItemStats;
}

export type CompRole = 'carry' | 'tank' | null;

export interface CompUnit {
  id: string;
  items: string[];
  /** 0 = 前排（最靠近敵人），3 = 後排 */
  row: number | null;
  col: number | null;
  star: number | null;
  role: CompRole;
}

export type Tier = 'OP' | 'S' | 'A' | 'B' | 'C' | 'D';

export interface Comp {
  id: string;
  name: string;
  tier: Tier;
  avgPlacement: number | null;
  top4Rate: number | null;
  winRate: number | null;
  /** 建議到達等級 */
  level?: number | null;
  /** 是否為重抽（低費三星）陣容 */
  isReroll?: boolean;
  /** 玩家自訂陣容 */
  custom?: boolean;
  champions: CompUnit[];
  /** 過渡階段棋盤（OP.GG 開局 / 前期 / 中期），最終陣容 = champions */
  stages?: CompStage[];
}

export interface CompStage {
  key: 'opening' | 'early' | 'mid';
  level: number;
  units: { id: string; row: number | null; col: number | null; star: number | null }[];
  /** 這個階段棋盤的樣本場數 / 前四率 */
  games?: number;
  top4Rate?: number | null;
}

export interface ChampionsFile {
  set: { number: number | string; name: string; mutator: string };
  updatedAt: string | null;
  champions: Champion[];
}

export interface ItemsFile {
  updatedAt: string | null;
  components: string[];
  items: Item[];
}

export interface CompsFile {
  updatedAt: string | null;
  source: 'opgg' | 'mock' | 'empty';
  patch?: string;
  note?: string;
  comps: Comp[];
}

/** 排陣模擬器中的一個棋子 */
export interface BoardUnit {
  id: string;
  star: number;
  items: string[];
  row: number;
  col: number;
}
