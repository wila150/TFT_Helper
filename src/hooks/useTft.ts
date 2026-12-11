import { useEffect, useMemo, useState } from 'react';
import { useTftStore } from '../store/useTftStore';
import { comps, compById, itemById, items } from '../data';
import { getCraftableItems, rankComps } from '../utils/itemMatcher';

export function useMediaQuery(query: string): boolean {
  const get = () => (typeof window !== 'undefined' ? window.matchMedia(query).matches : false);
  const [matches, setMatches] = useState(get);
  useEffect(() => {
    const mql = window.matchMedia(query);
    const onChange = () => setMatches(mql.matches);
    onChange();
    mql.addEventListener('change', onChange);
    return () => mql.removeEventListener('change', onChange);
  }, [query]);
  return matches;
}

export const useIsDesktop = () => useMediaQuery('(min-width: 1024px)');

export type LayoutMode = 'desktop' | 'landscape' | 'portrait';

/** desktop：寬 ≥ 1024 且高 > 500；landscape：橫放且高 ≤ 500（手機橫向）；其餘為 portrait */
export function useLayoutMode(): LayoutMode {
  const wide = useMediaQuery('(min-width: 1024px)');
  const shortLandscape = useMediaQuery('(orientation: landscape) and (max-height: 500px)');
  if (shortLandscape) return 'landscape';
  return wide ? 'desktop' : 'portrait';
}

/** 每個散件擁有數量 */
export function useComponentCounts(): Record<string, number> {
  const selected = useTftStore((s) => s.selectedComponents);
  return useMemo(() => {
    const m: Record<string, number> = {};
    for (const id of selected) m[id] = (m[id] ?? 0) + 1;
    return m;
  }, [selected]);
}

export function useCraftable() {
  const selected = useTftStore((s) => s.selectedComponents);
  return useMemo(() => getCraftableItems(selected, items), [selected]);
}

export function useRankedComps() {
  const selected = useTftStore((s) => s.selectedComponents);
  return useMemo(() => rankComps(comps, selected, itemById), [selected]);
}

export function usePinnedComp() {
  const id = useTftStore((s) => s.pinnedCompId);
  const snap = useTftStore((s) => s.pinnedSnapshot);
  return id ? compById.get(id) ?? snap ?? null : null;
}
