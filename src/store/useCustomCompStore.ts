import { create } from 'zustand';
import { createJSONStorage, persist } from 'zustand/middleware';
import type { BoardUnit, Champion, Comp, CompUnit, Item } from '../types';
import { registerCustomLookup } from '../data';

const TANK_COMP = /ChainVest|NegatronCloak|GiantsBelt/;

/** 把棋盤轉成陣容：自動推定主C（裝備最多 / 費用最高的遠程優先）與主坦（坦裝最多的近戰） */
export function boardToComp(
  name: string,
  board: readonly BoardUnit[],
  championById: ReadonlyMap<string, Champion>,
  itemById: ReadonlyMap<string, Item>,
  level: number,
): Comp {
  const tankScore = (u: BoardUnit) => u.items.reduce((s, i) => s + (itemById.get(i)?.composition.filter((c) => TANK_COMP.test(c)).length ?? 0), 0);
  const cost = (u: BoardUnit) => championById.get(u.id)?.cost ?? 0;
  const ranged = (u: BoardUnit) => (championById.get(u.id)?.range ?? 1) > 1;
  const carry = [...board].sort(
    (a, b) => b.items.length - a.items.length || tankScore(a) - tankScore(b) || Number(ranged(b)) - Number(ranged(a)) || cost(b) - cost(a),
  )[0];
  const tank = [...board].filter((u) => u !== carry && !ranged(u)).sort((a, b) => tankScore(b) - tankScore(a) || b.items.length - a.items.length || cost(b) - cost(a))[0];
  const champions: CompUnit[] = board.map((u) => ({
    id: u.id,
    items: [...u.items],
    row: u.row,
    col: u.col,
    star: u.star,
    role: u === carry ? 'carry' : u === tank ? 'tank' : null,
  }));
  return {
    id: `custom:${Date.now().toString(36)}${Math.random().toString(36).slice(2, 5)}`,
    name: name.trim() || '我的陣容',
    tier: 'B',
    avgPlacement: null,
    top4Rate: null,
    winRate: null,
    level,
    custom: true,
    champions,
  };
}

interface CustomCompState {
  comps: Comp[];
  save: (comp: Comp) => void;
  rename: (id: string, name: string) => void;
  remove: (id: string) => void;
  importAll: (list: Comp[]) => number;
}

export const useCustomCompStore = create<CustomCompState>()(
  persist(
    (set, get) => ({
      comps: [],
      save: (comp) => set((s) => ({ comps: [comp, ...s.comps.filter((c) => c.id !== comp.id)] })),
      rename: (id, name) => set((s) => ({ comps: s.comps.map((c) => (c.id === id ? { ...c, name } : c)) })),
      remove: (id) => set((s) => ({ comps: s.comps.filter((c) => c.id !== id) })),
      importAll: (list) => {
        const have = new Set(get().comps.map((c) => c.id));
        const fresh = list.filter((c) => c?.id?.startsWith('custom:') && Array.isArray(c.champions) && !have.has(c.id)).map((c) => ({ ...c, custom: true }));
        set((s) => ({ comps: [...fresh, ...s.comps] }));
        return fresh.length;
      },
    }),
    { name: 'tft-custom-comps-v1', storage: createJSONStorage(() => localStorage) },
  ),
);

export const getCustomComp = (id: string) => useCustomCompStore.getState().comps.find((c) => c.id === id);
registerCustomLookup(getCustomComp);
