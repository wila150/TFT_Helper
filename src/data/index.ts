import championsRaw from './champions.json';
import itemsRaw from './items.json';
import compsRaw from './comps.json';
import traitsRaw from './traits.json';
import type { Champion, ChampionsFile, Comp, CompsFile, Item, ItemsFile, Trait, TraitsFile } from '../types';

export const championsFile = championsRaw as unknown as ChampionsFile;
export const itemsFile = itemsRaw as unknown as ItemsFile;
export const compsFile = compsRaw as unknown as CompsFile;
export const traitsFile = traitsRaw as unknown as TraitsFile;

/** 資料中的圖片路徑是 /assets/...，部署在子路徑（GitHub Pages）時要加上 BASE_URL */
export const withBase = (p: string) => (p.startsWith('/') ? import.meta.env.BASE_URL + p.slice(1) : p);

export const champions: Champion[] = championsFile.champions.map((c) => ({ ...c, icon: withBase(c.icon) }));
export const items: Item[] = itemsFile.items.map((i) => ({ ...i, icon: withBase(i.icon) }));
export const comps: Comp[] = compsFile.comps;
export const traits: Trait[] = traitsFile.traits.map((t) => ({ ...t, icon: withBase(t.icon) }));
export const traitByName = new Map(traits.map((t) => [t.name, t]));

export const championById = new Map(champions.map((c) => [c.id, c]));
export const itemById = new Map(items.map((i) => [i.id, i]));
export const compById = new Map(comps.map((c) => [c.id, c]));

/** 9 宮格散件（依固定順序） */
export const componentItems: Item[] = itemsFile.components
  .map((id) => itemById.get(id))
  .filter((x): x is Item => Boolean(x));

export const hasData = champions.length > 0 && comps.length > 0;

/** 可放上棋盤 / 可在商店出現的英雄（1–5 費） */
export const boardChampions: Champion[] = champions.filter((c) => c.cost >= 1 && c.cost <= 5);

/** 已完成的成裝（含紋章），供裝備選擇器使用 */
export const completedItems: Item[] = items.filter((i) => !i.isComponent && i.composition.length === 2);

/** 依 id 找陣容（OP.GG 或自訂）；自訂陣容由 store 註冊查詢函式，避免循環引用 */
let customLookup: (id: string) => Comp | undefined = () => undefined;
export const registerCustomLookup = (fn: (id: string) => Comp | undefined) => (customLookup = fn);
export const findComp = (id: string | null | undefined): Comp | undefined => (id ? compById.get(id) ?? customLookup(id) : undefined);
