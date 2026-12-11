/**
 * Google 登入 + Firestore 雲端同步
 * 資料結構：users/{uid}/matches/{id}、users/{uid}/customComps/{id}
 * 安全規則：每位玩家只能讀寫自己的 users/{uid}；API Key（AI / Riot）不會上傳。
 */
import { initializeApp } from 'firebase/app';
import {
  GoogleAuthProvider,
  getAuth,
  getRedirectResult,
  onAuthStateChanged,
  signInWithPopup,
  signInWithRedirect,
  signOut,
  type User,
} from 'firebase/auth';
import { collection, deleteDoc, doc, getDocs, getFirestore, onSnapshot, setDoc, writeBatch, type Unsubscribe } from 'firebase/firestore';

// Firebase 網頁設定（公開資訊，安全性由 Firestore 規則保護）
const firebaseConfig = {
  apiKey: 'AIzaSyAYTzUOKZLkejHYezkkmlZ9b8fKKPUFcV8',
  authDomain: 'tft-helper-e7a11.firebaseapp.com',
  projectId: 'tft-helper-e7a11',
  storageBucket: 'tft-helper-e7a11.firebasestorage.app',
  messagingSenderId: '823186565674',
  appId: '1:823186565674:web:4a7293d8b78a1129cb3153',
};

export const app = initializeApp(firebaseConfig);
export const auth = getAuth(app);
export const db = getFirestore(app);

export type { User };

const isStandalone = () => window.matchMedia('(display-mode: standalone)').matches;

export async function signInGoogle() {
  const provider = new GoogleAuthProvider();
  provider.setCustomParameters({ prompt: 'select_account' });
  try {
    await signInWithPopup(auth, provider);
  } catch (e) {
    const code = (e as { code?: string }).code ?? '';
    // 手機 / 主畫面 App 擋彈出視窗時改用整頁跳轉
    if (code === 'auth/popup-blocked' || code === 'auth/operation-not-supported-in-this-environment' || isStandalone()) {
      await signInWithRedirect(auth, provider);
      return;
    }
    if (code !== 'auth/popup-closed-by-user' && code !== 'auth/cancelled-popup-request') throw e;
  }
}

export const completeRedirect = () => getRedirectResult(auth).catch(() => null);
export const signOutGoogle = () => signOut(auth);
export const watchAuth = (cb: (u: User | null) => void) => onAuthStateChanged(auth, cb);

/** Firestore 不接受 undefined：先做一次 JSON 清理 */
const clean = <T,>(v: T): T => JSON.parse(JSON.stringify(v));

export type Kind = 'matches' | 'customComps';

export async function pullAll<T extends { id: string }>(uid: string, kind: Kind): Promise<T[]> {
  const snap = await getDocs(collection(db, 'users', uid, kind));
  return snap.docs.map((d) => d.data() as T);
}

export async function pushMany<T extends { id: string }>(uid: string, kind: Kind, list: T[]) {
  for (let i = 0; i < list.length; i += 400) {
    const batch = writeBatch(db);
    for (const item of list.slice(i, i + 400)) batch.set(doc(db, 'users', uid, kind, encodeURIComponent(item.id)), clean(item));
    await batch.commit();
  }
}

export const putOne = <T extends { id: string }>(uid: string, kind: Kind, item: T) => setDoc(doc(db, 'users', uid, kind, encodeURIComponent(item.id)), clean(item));
export const removeOne = (uid: string, kind: Kind, id: string) => deleteDoc(doc(db, 'users', uid, kind, encodeURIComponent(id)));

export function listen<T extends { id: string }>(uid: string, kind: Kind, cb: (list: T[], fromCache: boolean) => void): Unsubscribe {
  return onSnapshot(collection(db, 'users', uid, kind), { includeMetadataChanges: false }, (snap) => cb(snap.docs.map((d) => d.data() as T), snap.metadata.fromCache));
}
