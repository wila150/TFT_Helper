export type ChampionRole = 'tank' | 'fighter' | 'carry';

export interface Champion {
  id: string;
  name: string;
  cost: number;
  traits: string[];
  role: ChampionRole;
  range: number;
  icon: string;
}

export interface Item {
  id: string;
  name: string;
  desc: string;
  icon: string;
  /** 成裝的兩個散件 apiName；散件為空陣列 */
  composition: string[];
  isComponent: boolean;
  isEmblem: boolean;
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
  champions: CompUnit[];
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
