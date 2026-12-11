import { create } from 'zustand';
import { createJSONStorage, persist } from 'zustand/middleware';
import { useMatchStore, type MatchRecord } from '../store/useMatchStore';
import { useCustomCompStore } from '../store/useCustomCompStore';
import type { Comp } from '../types';
import { completeRedirect, listen, pullAll, pushMany, putOne, removeOne, signInGoogle, signOutGoogle, watchAuth, type Kind, type User } from './firebase';

export type SyncState = 'off' | 'syncing' | 'synced' | 'offline' | 'error';

interface AccountState {
  user: { uid: string; name: string; email: string; photo: string | null } | null;
  /** 本機資料屬於哪個帳號（換帳號時避免資料混在一起） */
  ownerUid: string | null;
  sync: SyncState;
  error: string;
  setOwner: (uid: string | null) => void;
}

export const useAccount = create<AccountState>()(
  persist(
    (set) => ({
      user: null,
      ownerUid: null,
      sync: 'off',
      error: '',
      setOwner: (ownerUid) => set({ ownerUid }),
    }),
    { name: 'tft-account-v1', storage: createJSONStorage(() => localStorage), partialize: (s) => ({ ownerUid: s.ownerUid }) },
  ),
);

// ───────────────────────── 同步引擎 ─────────────────────────
let applyingRemote = false;
let unsubs: (() => void)[] = [];

function mergeById<T extends { id: string }>(local: T[], remote: T[]): T[] {
  const m = new Map<string, T>();
  for (const r of remote) m.set(r.id, r);
  for (const l of local) m.set(l.id, l); // 同 id 以本機為準（本機剛改過）
  return [...m.values()];
}

const sortMatches = (l: MatchRecord[]) => [...l].sort((a, b) => b.date.localeCompare(a.date));

function diffAndPush<T extends { id: string }>(uid: string, kind: Kind, prev: T[], next: T[]) {
  const prevMap = new Map(prev.map((x) => [x.id, x]));
  const nextIds = new Set(next.map((x) => x.id));
  for (const item of next) {
    const old = prevMap.get(item.id);
    if (!old || JSON.stringify(old) !== JSON.stringify(item)) putOne(uid, kind, item).catch(onSyncError);
  }
  for (const old of prev) if (!nextIds.has(old.id)) removeOne(uid, kind, old.id).catch(onSyncError);
}

function onSyncError(e: unknown) {
  useAccount.setState({ sync: navigator.onLine ? 'error' : 'offline', error: (e as Error).message });
}

async function startSync(u: User) {
  stopSync();
  const acc = useAccount.getState();
  useAccount.setState({ sync: 'syncing', error: '' });
  // 本機資料屬於另一個帳號 → 先清空，避免混在一起
  if (acc.ownerUid && acc.ownerUid !== u.uid) {
    applyingRemote = true;
    useMatchStore.setState({ matches: [] });
    useCustomCompStore.setState({ comps: [] });
    applyingRemote = false;
  }
  try {
    const [rm, rc] = await Promise.all([pullAll<MatchRecord>(u.uid, 'matches'), pullAll<Comp>(u.uid, 'customComps')]);
    const lm = useMatchStore.getState().matches;
    const lc = useCustomCompStore.getState().comps;
    const mm = sortMatches(mergeById(lm, rm));
    const mc = mergeById(lc, rc);
    applyingRemote = true;
    useMatchStore.setState({ matches: mm });
    useCustomCompStore.setState({ comps: mc });
    applyingRemote = false;
    // 上傳雲端沒有或不同的
    const rmMap = new Map(rm.map((x) => [x.id, JSON.stringify(x)]));
    const rcMap = new Map(rc.map((x) => [x.id, JSON.stringify(x)]));
    await pushMany(u.uid, 'matches', mm.filter((x) => rmMap.get(x.id) !== JSON.stringify(x)));
    await pushMany(u.uid, 'customComps', mc.filter((x) => rcMap.get(x.id) !== JSON.stringify(x)));
    useAccount.setState({ ownerUid: u.uid, sync: 'synced' });
  } catch (e) {
    applyingRemote = false;
    onSyncError(e);
  }

  // 本機變動 → 雲端
  unsubs.push(
    useMatchStore.subscribe((s, p) => {
      if (!applyingRemote && s.matches !== p.matches) diffAndPush(u.uid, 'matches', p.matches, s.matches);
    }),
    useCustomCompStore.subscribe((s, p) => {
      if (!applyingRemote && s.comps !== p.comps) diffAndPush(u.uid, 'customComps', p.comps, s.comps);
    }),
  );
  // 雲端變動（其他裝置）→ 本機
  unsubs.push(
    listen<MatchRecord>(u.uid, 'matches', (list) => {
      const cur = useMatchStore.getState().matches;
      if (JSON.stringify(sortMatches(list)) === JSON.stringify(cur)) return;
      applyingRemote = true;
      useMatchStore.setState({ matches: sortMatches(list) });
      applyingRemote = false;
      useAccount.setState({ sync: 'synced' });
    }),
    listen<Comp>(u.uid, 'customComps', (list) => {
      const cur = useCustomCompStore.getState().comps;
      const byId = new Map(cur.map((c) => [c.id, c]));
      if (list.length === cur.length && list.every((c) => JSON.stringify(byId.get(c.id)) === JSON.stringify(c))) return;
      applyingRemote = true;
      useCustomCompStore.setState({ comps: list });
      applyingRemote = false;
    }),
  );
}

function stopSync() {
  unsubs.forEach((u) => u());
  unsubs = [];
}

export function initAccount() {
  completeRedirect();
  watchAuth((u) => {
    if (u) {
      useAccount.setState({ user: { uid: u.uid, name: u.displayName ?? '玩家', email: u.email ?? '', photo: u.photoURL } });
      startSync(u);
    } else {
      stopSync();
      useAccount.setState({ user: null, sync: 'off' });
    }
  });
  window.addEventListener('online', () => useAccount.getState().sync === 'offline' && useAccount.setState({ sync: 'synced' }));
  window.addEventListener('offline', () => useAccount.getState().user && useAccount.setState({ sync: 'offline' }));
}

export const login = () =>
  signInGoogle().catch((e) => useAccount.setState({ sync: 'error', error: (e as Error).message }));

/** 登出；clearLocal = 同時清除本機的戰績與自訂陣容（共用裝置時建議） */
export async function logout(clearLocal: boolean) {
  stopSync();
  await signOutGoogle();
  if (clearLocal) {
    applyingRemote = true;
    useMatchStore.setState({ matches: [] });
    useCustomCompStore.setState({ comps: [] });
    applyingRemote = false;
    useAccount.setState({ ownerUid: null });
  }
}
