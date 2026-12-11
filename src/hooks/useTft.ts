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
  return id ? compById.get(id) ?? null : null;
}
