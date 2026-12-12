import { useState } from 'react';
import { Cloud, CloudOff, Loader2, LogIn, LogOut, RefreshCw } from 'lucide-react';
import { login, logout, useAccount } from '../cloud/useAccount';
import { useMatchStore } from '../store/useMatchStore';
import { useCustomCompStore } from '../store/useCustomCompStore';

const SYNC_TEXT = { off: '未登入', syncing: '同步中…', synced: '已同步', offline: '離線（恢復網路後自動同步）', error: '同步失敗' } as const;

function Avatar({ photo, name, size = 32 }: { photo: string | null; name: string; size?: number }) {
  return photo ? (
    <img src={photo} alt="" referrerPolicy="no-referrer" className="rounded-full ring-2 ring-accent/60" style={{ width: size, height: size }} />
  ) : (
    <span className="flex items-center justify-center rounded-full bg-accent font-bold text-ink-900" style={{ width: size, height: size }}>
      {name.slice(0, 1)}
    </span>
  );
}

/** 電腦版頂部 / 手機橫向側欄的小帳號按鈕 */
export function AccountChip({ onOpen }: { onOpen?: () => void }) {
  const user = useAccount((s) => s.user);
  const sync = useAccount((s) => s.sync);
  if (!user)
    return (
      <button type="button" onClick={login} className="inline-flex h-9 items-center gap-1.5 rounded-lg bg-accent px-3 text-sm font-bold text-ink-900">
        <LogIn size={16} /> 登入
      </button>
    );
  return (
    <button type="button" onClick={onOpen} className="inline-flex h-9 items-center gap-2 rounded-lg bg-ink-800 pr-3 pl-1 text-sm text-slate-200 ring-1 ring-ink-600" title={`${user.email}・${SYNC_TEXT[sync]}`}>
      <Avatar photo={user.photo} name={user.name} size={26} />
      <span className="max-w-24 truncate">{user.name}</span>
      {sync === 'syncing' ? <Loader2 size={14} className="animate-spin text-accent" /> : sync === 'synced' ? <Cloud size={14} className="text-emerald-300" /> : <CloudOff size={14} className="text-amber-300" />}
    </button>
  );
}

/** 帳號卡片：登入、同步狀態、登出 */
export function AccountPanel() {
  const user = useAccount((s) => s.user);
  const sync = useAccount((s) => s.sync);
  const error = useAccount((s) => s.error);
  const games = useMatchStore((s) => s.matches.length);
  const comps = useCustomCompStore((s) => s.comps.length);
  const [confirmOut, setConfirmOut] = useState(false);

  return (
    <section className="rounded-2xl bg-ink-800 p-3 ring-1 ring-accent/40 sm:p-4" data-tour="account">
      {user ? (
        <>
          <div className="flex items-center gap-3">
            <Avatar photo={user.photo} name={user.name} size={44} />
            <div className="min-w-0 flex-1">
              <div className="truncate font-bold text-white">{user.name}</div>
              <div className="truncate text-xs text-slate-400">{user.email}</div>
            </div>
            <span
              className={`inline-flex shrink-0 items-center gap-1 rounded-lg px-2 py-1 text-xs font-semibold ${
                sync === 'synced' ? 'bg-emerald-500/15 text-emerald-300' : sync === 'syncing' ? 'bg-accent/15 text-accent' : 'bg-amber-500/15 text-amber-200'
              }`}
            >
              {sync === 'syncing' ? <RefreshCw size={12} className="animate-spin" /> : sync === 'synced' ? <Cloud size={12} /> : <CloudOff size={12} />}
              {SYNC_TEXT[sync]}
            </span>
          </div>
          <p className="mt-2 text-xs text-slate-400">
            {games} 場戰績、{comps} 套自訂陣容已存在你的帳號，用同一個 Google 帳號在其他手機或電腦登入就會自動同步。Riot Key 不會上傳。
          </p>
          {sync === 'error' && <p className="mt-1 text-xs text-rose-300">錯誤：{error}</p>}
          {confirmOut ? (
            <div className="mt-3 grid grid-cols-2 gap-2">
              <button type="button" onClick={() => logout(true).then(() => setConfirmOut(false))} className="h-10 rounded-xl bg-rose-600 text-sm font-semibold text-white">
                登出並清除本機
              </button>
              <button type="button" onClick={() => logout(false).then(() => setConfirmOut(false))} className="h-10 rounded-xl bg-ink-700 text-sm text-slate-200">
                只登出
              </button>
              <p className="col-span-2 text-[11px] text-slate-500">共用裝置建議「登出並清除本機」；資料都還在雲端，下次登入會回來。</p>
            </div>
          ) : (
            <button type="button" onClick={() => setConfirmOut(true)} className="mt-3 inline-flex h-10 items-center gap-1.5 rounded-xl bg-ink-700 px-3 text-sm text-slate-200">
              <LogOut size={16} /> 登出
            </button>
          )}
        </>
      ) : (
        <>
          <div className="flex items-center gap-2">
            <Cloud size={20} className="text-accent" />
            <h3 className="font-bold text-white">登入保存你自己的紀錄</h3>
          </div>
          <p className="mt-1.5 text-xs leading-relaxed text-slate-400">
            用 Google 帳號登入後，戰績和自訂陣容會存在你自己的帳號，換手機或電腦都看得到，別人看不到你的資料。不登入也能用，資料只存在這台裝置。
          </p>
          <button type="button" onClick={login} className="mt-3 inline-flex h-12 w-full items-center justify-center gap-2 rounded-xl bg-white font-bold text-ink-900">
            <svg width="18" height="18" viewBox="0 0 48 48" aria-hidden="true">
              <path fill="#FFC107" d="M43.6 20.5H42V20H24v8h11.3C33.7 32.7 29.2 36 24 36c-6.6 0-12-5.4-12-12s5.4-12 12-12c3.1 0 5.8 1.2 7.9 3.1l5.7-5.7C34 6.1 29.3 4 24 4 12.9 4 4 12.9 4 24s8.9 20 20 20 20-8.9 20-20c0-1.3-.1-2.4-.4-3.5z" />
              <path fill="#FF3D00" d="M6.3 14.7l6.6 4.8C14.7 15.1 19 12 24 12c3.1 0 5.8 1.2 7.9 3.1l5.7-5.7C34 6.1 29.3 4 24 4 16.3 4 9.7 8.3 6.3 14.7z" />
              <path fill="#4CAF50" d="M24 44c5.2 0 9.9-2 13.4-5.2l-6.2-5.2C29.2 35.1 26.7 36 24 36c-5.2 0-9.6-3.3-11.3-7.9l-6.5 5C9.5 39.6 16.2 44 24 44z" />
              <path fill="#1976D2" d="M43.6 20.5H42V20H24v8h11.3c-.8 2.2-2.2 4.2-4.1 5.6l6.2 5.2C37 39.2 44 34 44 24c0-1.3-.1-2.4-.4-3.5z" />
            </svg>
            使用 Google 帳號登入
          </button>
          {sync === 'error' && <p className="mt-2 text-xs text-rose-300">登入失敗：{error}</p>}
        </>
      )}
    </section>
  );
}
