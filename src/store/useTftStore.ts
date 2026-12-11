import { create } from 'zustand';
import { createJSONStorage, persist } from 'zustand/middleware';
import type { Comp } from '../types';
import { compById } from '../data';

export type MobileTab = 'comps' | 'craft' | 'pinned' | 'plan' | 'review';
export type DesktopMode = 'quick' | 'plan' | 'review';
export type PlanView = 'board' | 'battle' | 'odds' | 'unlock';

interface TftState {
  /** 玩家目前擁有的散件 ID（可重複，例如 2 把大劍 = 兩筆） */
  selectedComponents: string[];
  /** 本局釘選陣容 */
  pinnedCompId: string | null;
  /** 釘選當下的陣容快照（資料更新後找不到原陣容時使用） */
  pinnedSnapshot: Comp | null;
  /** 手機版目前分頁 */
  mobileTab: MobileTab;
  /** 電腦版目前模式 */
  desktopMode: DesktopMode;
  /** 賽前規劃的子分頁 */
  planView: PlanView;
  /** 手機版頂部迷你條是否收合 */
  topBarCollapsed: boolean;
  /** 螢幕常亮 */
  keepAwake: boolean;
  setKeepAwake: (v: boolean) => void;
  /** 目前展開/開啟詳細的陣容（不儲存） */
  openCompId: string | null;

  addComponent: (id: string) => void;
  removeComponent: (id: string) => void;
  clearComponents: () => void;
  togglePin: (compId: string) => void;
  unpin: () => void;
  setMobileTab: (tab: MobileTab) => void;
  setDesktopMode: (m: DesktopMode) => void;
  setPlanView: (v: PlanView) => void;
  setTopBarCollapsed: (v: boolean) => void;
  setOpenCompId: (id: string | null) => void;
}

export const MAX_PER_COMPONENT = 9;

export const useTftStore = create<TftState>()(
  persist(
    (set) => ({
      selectedComponents: [],
      pinnedCompId: null,
      pinnedSnapshot: null,
      mobileTab: 'comps',
      desktopMode: 'quick',
      planView: 'board',
      topBarCollapsed: false,
      openCompId: null,
      keepAwake: false,
      setKeepAwake: (keepAwake) => set({ keepAwake }),

      addComponent: (id) =>
        set((s) =>
          s.selectedComponents.filter((x) => x === id).length >= MAX_PER_COMPONENT
            ? s
            : { selectedComponents: [...s.selectedComponents, id] },
        ),
      removeComponent: (id) =>
        set((s) => {
          const i = s.selectedComponents.lastIndexOf(id);
          if (i < 0) return s;
          const next = s.selectedComponents.slice();
          next.splice(i, 1);
          return { selectedComponents: next };
        }),
      clearComponents: () => set({ selectedComponents: [] }),
      togglePin: (compId) =>
        set((s) =>
          s.pinnedCompId === compId ? { pinnedCompId: null, pinnedSnapshot: null } : { pinnedCompId: compId, pinnedSnapshot: compById.get(compId) ?? null },
        ),
      unpin: () => set({ pinnedCompId: null, pinnedSnapshot: null }),
      setMobileTab: (mobileTab) => set({ mobileTab }),
      setDesktopMode: (desktopMode) => set({ desktopMode }),
      setPlanView: (planView) => set({ planView }),
      setTopBarCollapsed: (topBarCollapsed) => set({ topBarCollapsed }),
      setOpenCompId: (openCompId) => set({ openCompId }),
    }),
    {
      name: 'tft-helper-v1',
      storage: createJSONStorage(() => localStorage),
      partialize: (s) => ({
        selectedComponents: s.selectedComponents,
        pinnedCompId: s.pinnedCompId,
        pinnedSnapshot: s.pinnedSnapshot,
        mobileTab: s.mobileTab,
        desktopMode: s.desktopMode,
        planView: s.planView,
        topBarCollapsed: s.topBarCollapsed,
        keepAwake: s.keepAwake,
      }),
    },
  ),
);

