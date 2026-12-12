import { useMemo, useRef, useState } from 'react';
import { create } from 'zustand';
import { Bot, ChevronDown, Download, Flag, Loader2, Trash2, Trophy, Upload } from 'lucide-react';
import type { Comp } from '../types';
import { championById, compsFile, itemById } from '../data';
import { usePinnedComp } from '../hooks/useTft';
import { useTftStore } from '../store/useTftStore';
import { usePlannerStore } from '../store/usePlannerStore';
import { matchStats, useMatchStore, type MatchRecord } from '../store/useMatchStore';
import { useCustomCompStore } from '../store/useCustomCompStore';
import { callAi } from '../utils/ai';
import { useAccount } from '../cloud/useAccount';
import { HexBoard } from './HexBoard';
import { ChampionAvatar } from './icons';
import { Card } from './planner/Panels';
import { Modal } from './planner/Pickers';

export const PLACE_CLS = (p: number) =>
  p === 1 ? 'bg-gold text-ink-900' : p <= 4 ? 'bg-emerald-500 text-ink-900' : p <= 6 ? 'bg-slate-500 text-white' : 'bg-rose-600 text-white';

// ───────────────────────── 結束這局 ─────────────────────────
export const useEndGame = create<{ open: boolean; set: (v: boolean) => void }>((set) => ({ open: false, set: (open) => set({ open }) }));

export function EndGameHost() {
  const open = useEndGame((s) => s.open);
  const set = useEndGame((s) => s.set);
  return open ? <EndGameDialog onClose={() => set(false)} /> : null;
}

export function EndGameButton({ className = '' }: { className?: string }) {
  const setOpen = useEndGame((s) => s.set);
  return (
    <>
      <button
        type="button"
        onClick={() => setOpen(true)}
        className={`inline-flex h-10 items-center gap-1.5 rounded-lg bg-ink-700 px-3 text-sm font-semibold text-slate-100 hover:bg-ink-600 ${className}`}
      >
        <Flag size={16} className="text-gold" /> 結束這局
      </button>
    </>
  );
}

function EndGameDialog({ onClose }: { onClose: () => void }) {
  const pinned = usePinnedComp();
  const board = usePlannerStore((s) => s.board);
  const level = usePlannerStore((s) => s.level);
  const gold = usePlannerStore((s) => s.odds.gold);
  const components = useTftStore((s) => s.selectedComponents);
  const add = useMatchStore((s) => s.add);
  const [placement, setPlacement] = useState<number | null>(null);
  const [notes, setNotes] = useState('');
  const [reset, setReset] = useState(true);

  const save = () => {
    if (!placement) return;
    add({
      placement,
      compId: pinned?.id ?? null,
      compName: pinned?.name ?? null,
      tier: pinned?.tier ?? null,
      board,
      level,
      gold,
      components,
      notes: notes.trim(),
      patch: compsFile.patch ?? '',
    });
    if (reset) {
      useTftStore.getState().clearComponents();
      useTftStore.getState().unpin();
      usePlannerStore.getState().clearBoard();
    }
    onClose();
  };

  return (
    <Modal title="結束這局：記錄戰績" onClose={onClose}>
      <p className="mb-2 text-xs text-slate-400">這局拿到第幾名？</p>
      <div className="grid grid-cols-4 gap-2">
        {[1, 2, 3, 4, 5, 6, 7, 8].map((p) => (
          <button
            key={p}
            type="button"
            onClick={() => setPlacement(p)}
            className={`h-14 rounded-xl text-xl font-black transition ${placement === p ? `${PLACE_CLS(p)} ring-2 ring-white` : 'bg-ink-800 text-slate-200 ring-1 ring-ink-600'}`}
          >
            {p}
          </button>
        ))}
      </div>
      <div className="mt-3 rounded-xl bg-ink-900/60 p-2.5 text-xs text-slate-400">
        <div className="mb-1 font-semibold text-slate-300">會一起記錄</div>
        <div>陣容：{pinned ? pinned.name : '（未釘選）'}</div>
        <div>
          場上：{board.length ? board.map((u) => `${championById.get(u.id)?.name ?? u.id}${u.star}★`).join('、') : '（賽中面板沒有記錄）'}
        </div>
        <div>
          等級 {level}、金幣 {gold}、散件 {components.length} 件
        </div>
      </div>
      <textarea
        value={notes}
        onChange={(e) => setNotes(e.target.value)}
        rows={2}
        placeholder="一句心得（選填），例如：太晚轉陣容、主C 沒追到二星"
        className="mt-3 w-full rounded-xl bg-ink-900 p-3 text-sm text-white ring-1 ring-ink-600 outline-none placeholder:text-slate-600 focus:ring-accent"
      />
      <label className="mt-2 flex items-center gap-2 text-xs text-slate-300">
        <input type="checkbox" checked={reset} onChange={(e) => setReset(e.target.checked)} className="h-4 w-4 accent-cyan-400" />
        記錄後清空散件、棋盤與釘選，準備下一局
      </label>
      <button type="button" onClick={save} disabled={!placement} className="mt-3 h-12 w-full rounded-xl bg-accent font-bold text-ink-900 disabled:opacity-40">
        {placement ? `記錄第 ${placement} 名` : '請先選名次'}
      </button>
    </Modal>
  );
}

// ───────────────────────── 戰績統計 / 列表 ─────────────────────────
function boardAsComp(m: MatchRecord): Comp {
  return {
    id: m.id,
    name: m.compName ?? '',
    tier: m.tier ?? 'B',
    avgPlacement: null,
    top4Rate: null,
    winRate: null,
    champions: m.board.map((u) => ({ id: u.id, items: u.items, row: u.row, col: u.col, star: u.star, role: null })),
  };
}

function Trend({ list }: { list: readonly MatchRecord[] }) {
  const recent = [...list].slice(0, 20).reverse();
  if (recent.length < 2) return null;
  const W = 300;
  const H = 70;
  const bw = W / recent.length;
  return (
    <svg viewBox={`0 0 ${W} ${H + 12}`} className="mt-3 w-full" role="img" aria-label="最近名次走勢（越高越好）">
      <line x1={0} x2={W} y1={H - (H * 4.5) / 8} y2={H - (H * 4.5) / 8} stroke="#3a4560" strokeDasharray="3 3" />
      {recent.map((m, i) => {
        const h = (H * (9 - m.placement)) / 8;
        const color = m.placement === 1 ? '#f5c451' : m.placement <= 4 ? '#34d399' : m.placement <= 6 ? '#64748b' : '#e11d48';
        return (
          <g key={m.id}>
            <rect x={i * bw + 2} y={H - h} width={bw - 4} height={h} rx={3} fill={color} />
            <text x={i * bw + bw / 2} y={H + 10} fontSize={8} fill="#94a3b8" textAnchor="middle">
              {m.placement}
            </text>
          </g>
        );
      })}
    </svg>
  );
}

function download(name: string, text: string, type: string) {
  const a = document.createElement('a');
  a.href = URL.createObjectURL(new Blob([text], { type }));
  a.download = name;
  a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 1000);
}

function MatchRow({ m }: { m: MatchRecord }) {
  const [open, setOpen] = useState(false);
  const [busy, setBusy] = useState(false);
  const [confirmDel, setConfirmDel] = useState(false);
  const signedIn = useAccount((s) => Boolean(s.user));
  const update = useMatchStore((s) => s.update);
  const remove = useMatchStore((s) => s.remove);
  const carry = [...m.board].sort((a, b) => b.items.length - a.items.length || b.star - a.star)[0];
  const d = new Date(m.date);

  const review = async () => {
    setBusy(true);
    try {
      const boardText = m.board
        .map((u) => `${championById.get(u.id)?.name}${u.star}★${u.items.length ? `（${u.items.map((i) => itemById.get(i)?.name).join('、')}）` : ''}`)
        .join('、');
      const text = await callAi({
        prompt: `這是一場已結束對局的賽後檢討。\n【名次】第 ${m.placement} 名\n【目標陣容】${m.compName ?? '未釘選'}\n【最終棋盤】${boardText || '未記錄'}\n【等級 / 金幣】${m.level} / ${m.gold}\n【散件】${m.components.map((c) => itemById.get(c)?.name).join('、') || '未記錄'}\n【玩家心得】${m.notes || '無'}\n請指出 2～3 個可以改進的地方，並各給一個下次可以嘗試的做法。`,
      });
      update(m.id, { review: text });
    } catch (e) {
      update(m.id, { review: `錯誤：${(e as Error).message}` });
    } finally {
      setBusy(false);
    }
  };

  return (
    <li className="rounded-xl bg-ink-900/60 ring-1 ring-ink-700">
      <button type="button" onClick={() => setOpen(!open)} className="flex w-full items-center gap-2.5 p-2 text-left">
        <span className={`flex h-9 w-9 shrink-0 items-center justify-center rounded-lg text-lg font-black ${PLACE_CLS(m.placement)}`}>{m.placement}</span>
        {carry ? <ChampionAvatar id={carry.id} size={32} title={false} /> : <span className="h-8 w-8 rounded-lg bg-ink-700" />}
        <div className="min-w-0 flex-1">
          <div className="truncate text-sm text-slate-100">{m.compName ?? '未釘選陣容'}</div>
          <div className="truncate text-[11px] text-slate-500">
            {d.toLocaleDateString('zh-TW')} {d.toLocaleTimeString('zh-TW', { hour: '2-digit', minute: '2-digit', hour12: false })}
            {m.notes ? ` · ${m.notes}` : ''}
          </div>
        </div>
        <ChevronDown size={18} className={`shrink-0 text-slate-500 transition ${open ? 'rotate-180' : ''}`} />
      </button>
      {open && (
        <div className="space-y-2 border-t border-ink-700 p-2.5">
          {m.board.length > 0 ? (
            <div className="rounded-xl bg-ink-850 p-2 ring-1 ring-ink-700">
              <HexBoard comp={boardAsComp(m)} size="md" />
            </div>
          ) : (
            <p className="text-xs text-slate-500">這局沒有記錄棋盤（賽中面板沒有點英雄）。</p>
          )}
          <div className="text-xs text-slate-400">
            等級 {m.level} · 金幣 {m.gold} · 版本 {m.patch || '—'}
            {m.components.length > 0 && ` · 散件：${m.components.map((c) => itemById.get(c)?.name).join('、')}`}
          </div>
          <textarea
            value={m.notes}
            onChange={(e) => update(m.id, { notes: e.target.value })}
            rows={2}
            placeholder="補充心得"
            className="w-full rounded-lg bg-ink-900 p-2 text-sm text-white ring-1 ring-ink-600 outline-none focus:ring-accent"
          />
          {m.review && <div className="rounded-lg bg-ink-800 p-2.5 text-sm leading-relaxed whitespace-pre-wrap text-slate-200">{m.review}</div>}
          <div className="flex gap-2">
            <button
              type="button"
              onClick={review}
              disabled={busy || !signedIn}
              className="inline-flex h-10 flex-1 items-center justify-center gap-1.5 rounded-lg bg-linear-to-r from-accent-2 to-accent text-sm font-bold text-ink-900 disabled:opacity-40"
            >
              {busy ? <Loader2 size={16} className="animate-spin" /> : <Bot size={16} />}
              {signedIn ? 'AI 檢討這局' : '登入後可用 AI 檢討'}
            </button>
            <button
              type="button"
              onClick={() => (confirmDel ? remove(m.id) : setConfirmDel(true))}
              onBlur={() => setConfirmDel(false)}
              className={`flex h-10 items-center justify-center gap-1 rounded-lg px-3 text-xs ${confirmDel ? 'bg-rose-600 text-white' : 'bg-ink-700 text-slate-300 hover:bg-rose-600'}`}
              aria-label="刪除這筆紀錄"
            >
              <Trash2 size={16} />
              {confirmDel && '再按一次刪除'}
            </button>
          </div>
        </div>
      )}
    </li>
  );
}

export function MatchHistory() {
  const matches = useMatchStore((s) => s.matches);
  const importAll = useMatchStore((s) => s.importAll);
  const stats = useMemo(() => matchStats(matches), [matches]);
  const [showAll, setShowAll] = useState(false);
  const [msg, setMsg] = useState('');
  const fileRef = useRef<HTMLInputElement>(null);

  const exportCsv = () => {
    const head = '日期,名次,陣容,等級,金幣,棋盤,心得';
    const rows = matches.map((m) =>
      [
        new Date(m.date).toLocaleString('zh-TW', { hour12: false }),
        m.placement,
        m.compName ?? '',
        m.level,
        m.gold,
        m.board.map((u) => `${championById.get(u.id)?.name ?? u.id}${u.star}★`).join(' '),
        m.notes,
      ]
        .map((v) => `"${String(v).replace(/"/g, '""')}"`)
        .join(','),
    );
    download(`tft-戰績-${new Date().toISOString().slice(0, 10)}.csv`, '﻿' + [head, ...rows].join('\n'), 'text/csv');
  };

  return (
    <Card title="我的戰績" icon={<Trophy size={18} className="text-gold" />}>
      {stats.games ? (
        <>
          <div className="grid grid-cols-4 gap-2 text-center">
            {[
              ['場數', String(stats.games)],
              ['平均名次', stats.avg.toFixed(2)],
              ['前四率', `${Math.round(stats.top4 * 100)}%`],
              ['吃雞率', `${Math.round(stats.win * 100)}%`],
            ].map(([l, v]) => (
              <div key={l} className="rounded-xl bg-ink-900/60 p-2">
                <div className="text-[10px] text-slate-400">{l}</div>
                <div className="text-lg font-black text-white tabular-nums">{v}</div>
              </div>
            ))}
          </div>
          <Trend list={matches} />
          <h4 className="mt-3 mb-1 text-xs font-semibold text-slate-400">各陣容表現</h4>
          <div className="overflow-x-auto">
            <table className="w-full text-xs tabular-nums">
              <thead className="text-slate-500">
                <tr>
                  <th className="py-1 text-left font-normal">陣容</th>
                  <th className="font-normal">場數</th>
                  <th className="font-normal">平均</th>
                  <th className="font-normal">前四</th>
                </tr>
              </thead>
              <tbody>
                {stats.byComp.slice(0, 8).map((c) => (
                  <tr key={c.name} className="border-t border-ink-700">
                    <td className="max-w-40 truncate py-1.5 text-slate-200">{c.name}</td>
                    <td className="text-center text-slate-300">{c.games}</td>
                    <td className={`text-center font-semibold ${c.avg <= 4 ? 'text-emerald-300' : 'text-rose-300'}`}>{c.avg.toFixed(2)}</td>
                    <td className="text-center text-slate-300">{Math.round(c.top4 * 100)}%</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <h4 className="mt-3 mb-1 text-xs font-semibold text-slate-400">每一局</h4>
          <ul className="space-y-1.5">
            {(showAll ? matches : matches.slice(0, 10)).map((m) => (
              <MatchRow key={m.id} m={m} />
            ))}
          </ul>
          {matches.length > 10 && (
            <button type="button" onClick={() => setShowAll(!showAll)} className="mt-2 w-full rounded-lg py-2 text-xs text-slate-400 hover:bg-ink-700">
              {showAll ? '收合' : `顯示全部 ${matches.length} 場`}
            </button>
          )}
        </>
      ) : (
        <p className="text-sm leading-relaxed text-slate-400">
          還沒有紀錄。每局結束時，在「本局釘選」頁按 <b className="text-slate-200">結束這局</b> 選名次，就會自動記下陣容、場上英雄、等級與散件。
        </p>
      )}
      <div className="mt-3 flex flex-wrap gap-2">
        <button
          type="button"
          onClick={() =>
            download(
              `tft-戰績備份-${new Date().toISOString().slice(0, 10)}.json`,
              JSON.stringify({ version: 2, matches, customComps: useCustomCompStore.getState().comps }, null, 2),
              'application/json',
            )
          }
          disabled={!matches.length && !useCustomCompStore.getState().comps.length}
          className="inline-flex h-9 items-center gap-1 rounded-lg bg-ink-700 px-3 text-xs text-slate-200 disabled:opacity-40"
        >
          <Download size={14} /> 備份（JSON）
        </button>
        <button type="button" onClick={exportCsv} disabled={!matches.length} className="inline-flex h-9 items-center gap-1 rounded-lg bg-ink-700 px-3 text-xs text-slate-200 disabled:opacity-40">
          <Download size={14} /> 匯出 CSV
        </button>
        <button type="button" onClick={() => fileRef.current?.click()} className="inline-flex h-9 items-center gap-1 rounded-lg bg-ink-700 px-3 text-xs text-slate-200">
          <Upload size={14} /> 匯入備份
        </button>
        <input
          ref={fileRef}
          type="file"
          accept="application/json,.json"
          hidden
          onChange={async (e) => {
            const f = e.target.files?.[0];
            e.target.value = '';
            if (!f) return;
            try {
              const data = JSON.parse(await f.text());
              const list = Array.isArray(data) ? data : data?.matches ?? [];
              const n = Array.isArray(list) ? importAll(list) : 0;
              const c = Array.isArray(data?.customComps) ? useCustomCompStore.getState().importAll(data.customComps) : 0;
              setMsg(`已匯入 ${n} 場戰績${c ? `、${c} 套自訂陣容` : ''}（重複的會略過）`);
            } catch {
              setMsg('檔案格式不正確');
            }
          }}
        />
      </div>
      {msg && <p className="mt-2 text-xs text-amber-200">{msg}</p>}
      <p className="mt-2 text-[11px] text-slate-500">紀錄只存在這台裝置的瀏覽器，換裝置前請先備份。</p>
    </Card>
  );
}
