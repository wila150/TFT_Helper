import { create } from 'zustand';
import { createJSONStorage, persist } from 'zustand/middleware';
import type { BoardUnit } from '../types';
import { DEFAULT_TABLES, type OddsInput, type OddsTables } from '../utils/odds';

export type AiProvider = 'anthropic' | 'openai' | 'gemini';

interface PlannerState {
  board: BoardUnit[];
  /** 目前等級（人口上限） */
  level: number;
  /** 戰鬥模擬的對手陣容 id */
  opponentId: string | null;
  odds: OddsInput & { championId: string | null };
  tables: OddsTables;
  ai: { provider: AiProvider; apiKey: string; model: string };
  /** Riot API 通道（Key 只存在本機） */
  riot: { apiKey: string; riotId: string; platform: string; lastSync: string | null };
  setRiot: (patch: Partial<PlannerState['riot']>) => void;
  /** 賽後檢討筆記 */
  notes: string;

  placeUnit: (id: string, row: number, col: number) => void;
  moveUnit: (fromRow: number, fromCol: number, toRow: number, toCol: number) => void;
  removeUnit: (row: number, col: number) => void;
  setStar: (row: number, col: number, star: number) => void;
  addItem: (row: number, col: number, itemId: string) => void;
  removeItem: (row: number, col: number, index: number) => void;
  setBoard: (board: BoardUnit[]) => void;
  clearBoard: () => void;
  setLevel: (level: number) => void;
  setOpponent: (id: string | null) => void;
  setOdds: (patch: Partial<PlannerState['odds']>) => void;
  setTables: (t: OddsTables) => void;
  setAi: (patch: Partial<PlannerState['ai']>) => void;
  setNotes: (notes: string) => void;
}

const at = (b: BoardUnit[], r: number, c: number) => b.findIndex((u) => u.row === r && u.col === c);

export const DEFAULT_MODELS: Record<AiProvider, string> = {
  anthropic: 'claude-sonnet-5-5',
  openai: '',
  gemini: 'gemini-flash-latest',
};

export const usePlannerStore = create<PlannerState>()(
  persist(
    (set) => ({
      board: [],
      level: 8,
      opponentId: null,
      odds: {
        level: 7,
        xp: 0,
        gold: 50,
        cost: 3,
        owned: 3,
        goal: 9,
        othersHold: 0,
        sameCostTaken: 0,
        distinct: 14,
        reserve: 0,
        championId: null,
      },
      tables: DEFAULT_TABLES,
      ai: { provider: 'anthropic', apiKey: '', model: DEFAULT_MODELS.anthropic },
      riot: { apiKey: '', riotId: '', platform: 'tw2', lastSync: null },
      setRiot: (patch) => set((s) => ({ riot: { ...s.riot, ...patch } })),
      notes: '',

      placeUnit: (id, row, col) =>
        set((s) => {
          const b = s.board.filter((u) => !(u.row === row && u.col === col));
          return { board: [...b, { id, star: 1, items: [], row, col }] };
        }),
      moveUnit: (fr, fc, tr, tc) =>
        set((s) => {
          const b = s.board.map((u) => ({ ...u }));
          const a = at(b, fr, fc);
          if (a < 0) return s;
          const t = at(b, tr, tc);
          if (t >= 0) {
            b[t].row = fr;
            b[t].col = fc;
          }
          b[a].row = tr;
          b[a].col = tc;
          return { board: b };
        }),
      removeUnit: (row, col) => set((s) => ({ board: s.board.filter((u) => !(u.row === row && u.col === col)) })),
      setStar: (row, col, star) => set((s) => ({ board: s.board.map((u) => (u.row === row && u.col === col ? { ...u, star } : u)) })),
      addItem: (row, col, itemId) =>
        set((s) => ({
          board: s.board.map((u) => (u.row === row && u.col === col && u.items.length < 3 ? { ...u, items: [...u.items, itemId] } : u)),
        })),
      removeItem: (row, col, index) =>
        set((s) => ({
          board: s.board.map((u) => (u.row === row && u.col === col ? { ...u, items: u.items.filter((_, i) => i !== index) } : u)),
        })),
      setBoard: (board) => set({ board }),
      clearBoard: () => set({ board: [] }),
      setLevel: (level) => set({ level: Math.min(10, Math.max(1, level)) }),
      setOpponent: (opponentId) => set({ opponentId }),
      setOdds: (patch) => set((s) => ({ odds: { ...s.odds, ...patch } })),
      setTables: (tables) => set({ tables }),
      setAi: (patch) => set((s) => ({ ai: { ...s.ai, ...patch } })),
      setNotes: (notes) => set({ notes }),
    }),
    {
      name: 'tft-planner-v1',
      storage: createJSONStorage(() => localStorage),
      version: 2,
      // v2：AI 改用內建免費 Gemini，清掉以前存的 AI Key
      migrate: (persisted) => ({ ...(persisted as object), ai: { provider: 'gemini', apiKey: '', model: '' } }) as never,
    },
  ),
);
