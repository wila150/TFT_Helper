import { create } from 'zustand';
import { createJSONStorage, persist } from 'zustand/middleware';
import type { BoardUnit, Tier } from '../types';

export interface MatchRecord {
  id: string;
  /** ISO 時間 */
  date: string;
  /** 1–8 */
  placement: number;
  compId: string | null;
  compName: string | null;
  tier: Tier | null;
  /** 對局結束時的棋盤（賽中面板 / 排陣頁） */
  board: BoardUnit[];
  level: number;
  gold: number;
  /** 本局點過的散件 */
  components: string[];
  notes: string;
  patch: string;
  /** AI 檢討結果（若有） */
  review?: string;
}

interface MatchState {
  matches: MatchRecord[];
  add: (m: Omit<MatchRecord, 'id' | 'date'>) => void;
  update: (id: string, patch: Partial<MatchRecord>) => void;
  remove: (id: string) => void;
  importAll: (list: MatchRecord[]) => number;
}

export const useMatchStore = create<MatchState>()(
  persist(
    (set, get) => ({
      matches: [],
      add: (m) =>
        set((s) => ({
          matches: [{ ...m, id: `${Date.now().toString(36)}${Math.random().toString(36).slice(2, 6)}`, date: new Date().toISOString() }, ...s.matches],
        })),
      update: (id, patch) => set((s) => ({ matches: s.matches.map((m) => (m.id === id ? { ...m, ...patch } : m)) })),
      remove: (id) => set((s) => ({ matches: s.matches.filter((m) => m.id !== id) })),
      importAll: (list) => {
        const have = new Set(get().matches.map((m) => m.id));
        const fresh = list.filter((m) => m && m.id && m.placement >= 1 && m.placement <= 8 && !have.has(m.id));
        set((s) => ({ matches: [...fresh, ...s.matches].sort((a, b) => b.date.localeCompare(a.date)) }));
        return fresh.length;
      },
    }),
    { name: 'tft-matches-v1', storage: createJSONStorage(() => localStorage) },
  ),
);

export interface MatchStats {
  games: number;
  avg: number;
  top4: number;
  win: number;
  byComp: { name: string; games: number; avg: number; top4: number }[];
}

export function matchStats(list: readonly MatchRecord[]): MatchStats {
  const games = list.length;
  if (!games) return { games: 0, avg: 0, top4: 0, win: 0, byComp: [] };
  const sum = list.reduce((s, m) => s + m.placement, 0);
  const groups = new Map<string, MatchRecord[]>();
  for (const m of list) {
    const k = m.compName ?? '（未釘選）';
    groups.set(k, [...(groups.get(k) ?? []), m]);
  }
  return {
    games,
    avg: sum / games,
    top4: list.filter((m) => m.placement <= 4).length / games,
    win: list.filter((m) => m.placement === 1).length / games,
    byComp: [...groups.entries()]
      .map(([name, ms]) => ({
        name,
        games: ms.length,
        avg: ms.reduce((s, m) => s + m.placement, 0) / ms.length,
        top4: ms.filter((m) => m.placement <= 4).length / ms.length,
      }))
      .sort((a, b) => b.games - a.games || a.avg - b.avg),
  };
}
