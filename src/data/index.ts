import championsRaw from './champions.json';
import itemsRaw from './items.json';
import compsRaw from './comps.json';
import type { Champion, ChampionsFile, Comp, CompsFile, Item, ItemsFile } from '../types';

export const championsFile = championsRaw as unknown as ChampionsFile;
export const itemsFile = itemsRaw as unknown as ItemsFile;
export const compsFile = compsRaw as unknown as CompsFile;

export const champions: Champion[] = championsFile.champions;
export const items: Item[] = itemsFile.items;
export const comps: Comp[] = compsFile.comps;

export const championById = new Map(champions.map((c) => [c.id, c]));
export const itemById = new Map(items.map((i) => [i.id, i]));
export const compById = new Map(comps.map((c) => [c.id, c]));

/** 9 宮格散件（依固定順序） */
export const componentItems: Item[] = itemsFile.components
  .map((id) => itemById.get(id))
  .filter((x): x is Item => Boolean(x));

export const hasData = champions.length > 0 && comps.length > 0;
