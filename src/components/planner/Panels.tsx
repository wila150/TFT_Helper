import { useMemo, useState, type ReactNode } from 'react';
import { Bookmark, Download, Info, Play, Save, Swords, Trash2, TrendingUp } from 'lucide-react';
import { boardToComp, useCustomCompStore } from '../../store/useCustomCompStore';
import { useMatchStore } from '../../store/useMatchStore';
import { PinButton } from '../CompDetail';
import { useAllComps } from '../../hooks/useTft';
import { championById, comps, findComp, itemById, traitByName } from '../../data';
import { usePlannerStore } from '../../store/usePlannerStore';
import { compToBoard, computeTraits, improveOptions, predict } from '../../utils/predict';
import { simulateMany, type BattleSummary } from '../../utils/combat';
import { ChampionAvatar, TierBadge } from '../icons';

const STYLE_CLS = ['bg-ink-700 text-slate-400', 'bg-amber-800/70 text-amber-100', 'bg-amber-700/80 text-amber-50', 'bg-slate-300 text-ink-900', 'bg-gold text-ink-900', 'bg-linear-to-r from-fuchsia-400 to-cyan-300 text-ink-900'];

export function Card({ title, icon, children, right, tour }: { title: string; icon?: ReactNode; children: ReactNode; right?: ReactNode; tour?: string }) {
  return (
    <section className="rounded-2xl bg-ink-800 p-3 ring-1 ring-ink-700 sm:p-4" data-tour={tour}>
      <div className="mb-3 flex items-center gap-2">
        {icon}
        <h3 className="flex-1 text-sm font-bold text-white">{title}</h3>
        {right}
      </div>
      {children}
    </section>
  );
}

export function TraitsBar() {
  const board = usePlannerStore((s) => s.board);
  const list = useMemo(() => computeTraits(board, championById, traitByName, itemById), [board]);
  if (!list.length) return null;
  return (
    <div className="flex flex-wrap gap-1.5">
      {list.map((t) => (
        <span
          key={t.trait.id}
          title={[t.trait.desc, ...t.trait.levels.map((l) => l.desc)].join('\n')}
          className={`inline-flex h-8 items-center gap-1.5 rounded-lg px-2 text-xs font-semibold ${STYLE_CLS[Math.min(5, t.levelIndex >= 0 ? Math.max(1, t.style) : 0)]}`}
        >
          <img src={t.trait.icon} alt="" className="h-4 w-4 opacity-90 invert-[.1]" />
          {t.trait.name}
          <span className="tabular-nums opacity-80">
            {t.count}
            {t.next ? `/${t.next}` : ''}
          </span>
        </span>
      ))}
    </div>
  );
}

// ───────────────────────── 名次預測 ─────────────────────────
export function PredictionPanel() {
  const board = usePlannerStore((s) => s.board);
  const level = usePlannerStore((s) => s.level);
  const setBoard = usePlannerStore((s) => s.setBoard);
  const setLevel = usePlannerStore((s) => s.setLevel);
  const pred = useMemo(() => predict(board, comps), [board]);
  const options = useMemo(() => improveOptions(board, comps, championById, itemById, level), [board, level]);
  const similarList: { comp: (typeof comps)[number]; similarity: number; completeness: number }[] = board.length
    ? pred.matches
    : comps.slice(0, 6).map((comp) => ({ comp, similarity: 0, completeness: 0 }));
  const color = pred.placement <= 3.5 ? 'text-emerald-300' : pred.placement <= 4.5 ? 'text-amber-300' : 'text-rose-300';

  return (
    <div className="space-y-3">
      <Card title="名次預測" icon={<TrendingUp size={18} className="text-accent" />}>
        {board.length ? (
          <>
            <div className="flex items-end gap-4">
              <div>
                <div className="text-[11px] text-slate-400">預估平均名次</div>
                <div className={`text-4xl font-black tabular-nums ${color}`}>{pred.placement.toFixed(2)}</div>
              </div>
              <div>
                <div className="text-[11px] text-slate-400">前四機率</div>
                <div className="text-2xl font-bold text-white tabular-nums">{Math.round(pred.top4 * 100)}%</div>
              </div>
              <div className="ml-auto w-28">
                <div className="text-[11px] text-slate-400">參考可信度</div>
                <div className="mt-1 h-2 overflow-hidden rounded-full bg-ink-700">
                  <div className="h-full rounded-full bg-accent" style={{ width: `${Math.round(pred.confidence * 100)}%` }} />
                </div>
                <div className="mt-0.5 text-right text-[11px] text-slate-500">{Math.round(pred.confidence * 100)}%</div>
              </div>
            </div>
            <p className="mt-2 flex gap-1 text-[11px] leading-relaxed text-slate-500">
              <Info size={12} className="mt-0.5 shrink-0" />
              依 OP.GG 當期陣容數據做相似度加權的統計推估，不含海克斯、經濟與對手，僅供賽前 / 賽後參考。
            </p>
          </>
        ) : (
          <p className="text-sm text-slate-500">先在棋盤放上英雄，或從下方相似陣容載入。</p>
        )}
      </Card>

      {options.length > 0 && (
        <Card title="可考慮的調整（由你決定）">
          <ul className="space-y-1.5">
            {options.map((o) => (
              <li key={o.label} className="flex items-center gap-2 rounded-xl bg-ink-900/60 p-2">
                <div className="min-w-0 flex-1">
                  <div className="truncate text-sm font-semibold text-slate-100">{o.label}</div>
                  <div className="truncate text-[11px] text-slate-500">{o.detail}</div>
                </div>
                <span className="shrink-0 text-xs text-emerald-300 tabular-nums">
                  {o.placement.toFixed(2)}（↑{o.delta.toFixed(2)}）
                </span>
                <button
                  type="button"
                  onClick={() => {
                    setBoard(o.board);
                    if (o.board.length > level) setLevel(o.board.length);
                  }}
                  className="h-9 shrink-0 rounded-lg bg-ink-700 px-3 text-xs font-semibold hover:bg-accent hover:text-ink-900">
                  試試看
                </button>
              </li>
            ))}
          </ul>
        </Card>
      )}

      <Card title={board.length ? '最相似的 OP.GG 陣容' : '從 OP.GG 陣容開始'}>
        <ul className="space-y-1.5">
          {similarList.map((m) => (
            <li key={m.comp.id} className="flex items-center gap-2 rounded-xl bg-ink-900/60 p-2">
              <TierBadge tier={m.comp.tier} size="sm" />
              <div className="min-w-0 flex-1">
                <div className="truncate text-sm text-slate-100">{m.comp.name}</div>
                <div className="text-[11px] text-slate-500">
                  均 {m.comp.avgPlacement?.toFixed(2) ?? '—'}
                  {board.length ? ` · 相似 ${Math.round(m.similarity * 100)}% · 完成 ${Math.round(m.completeness * 100)}%` : ''}
                </div>
              </div>
              <button
                type="button"
                onClick={() => {
                  const b = compToBoard(m.comp);
                  setBoard(b);
                  setLevel(Math.max(m.comp.level ?? 0, b.length, level));
                }}
                className="inline-flex h-9 shrink-0 items-center gap-1 rounded-lg bg-ink-700 px-3 text-xs font-semibold hover:bg-accent hover:text-ink-900"
              >
                <Download size={14} /> 載入
              </button>
            </li>
          ))}
        </ul>
      </Card>
    </div>
  );
}

// ───────────────────────── 戰鬥模擬 ─────────────────────────
export function BattlePanel() {
  const board = usePlannerStore((s) => s.board);
  const opponentId = usePlannerStore((s) => s.opponentId);
  const setOpponent = usePlannerStore((s) => s.setOpponent);
  const [runs, setRuns] = useState(200);
  const [result, setResult] = useState<BattleSummary | null>(null);
  const [prev, setPrev] = useState<number | null>(null);
  const [busy, setBusy] = useState(false);
  const allComps = useAllComps();
  const opp = findComp(opponentId) ?? comps[0];
  const maxDealt = Math.max(1, ...(result?.units.map((u) => u.dealt) ?? [1]));

  const run = () => {
    if (!opp || !board.length) return;
    setBusy(true);
    setTimeout(() => {
      const r = simulateMany(board, compToBoard(opp), championById, itemById, runs, traitByName);
      setPrev(result ? result.winRate : null);
      setResult(r);
      setBusy(false);
    }, 20);
  };

  return (
    <div className="space-y-3">
      <Card title="戰鬥模擬（近似）" icon={<Swords size={18} className="text-accent" />}>
        <label className="mb-1 block text-[11px] text-slate-400">對手（OP.GG 陣容，使用其站位與裝備）</label>
        <select
          value={opp?.id ?? ''}
          onChange={(e) => {
            setOpponent(e.target.value);
            setResult(null);
            setPrev(null);
          }}
          className="h-11 w-full rounded-xl bg-ink-900 px-3 text-sm text-white ring-1 ring-ink-600 outline-none focus:ring-accent"
        >
          {allComps.map((c) => (
            <option key={c.id} value={c.id}>
              [{c.custom ? '自訂' : c.tier}] {c.name}（均 {c.avgPlacement?.toFixed(2) ?? '—'}）
            </option>
          ))}
        </select>
        <div className="mt-3 flex items-center gap-2">
          <div className="flex overflow-hidden rounded-xl ring-1 ring-ink-600">
            {[100, 200, 500].map((n) => (
              <button key={n} type="button" onClick={() => setRuns(n)} className={`h-11 px-3 text-xs font-semibold ${runs === n ? 'bg-ink-600 text-white' : 'bg-ink-900 text-slate-400'}`}>
                {n} 場
              </button>
            ))}
          </div>
          <button
            type="button"
            onClick={run}
            disabled={!board.length || busy}
            className="inline-flex h-11 flex-1 items-center justify-center gap-2 rounded-xl bg-accent font-bold text-ink-900 disabled:opacity-40"
          >
            <Play size={18} fill="currentColor" /> {busy ? '模擬中…' : '開始模擬'}
          </button>
        </div>
        {!board.length && <p className="mt-2 text-xs text-slate-500">請先在棋盤放上你的陣容。</p>}
      </Card>

      {result && (
        <Card title="結果">
          <div className="grid grid-cols-3 gap-2 text-center">
            <div className="rounded-xl bg-ink-900/60 p-2">
              <div className="text-[11px] text-slate-400">勝率</div>
              <div className={`text-2xl font-black tabular-nums ${result.winRate >= 0.5 ? 'text-emerald-300' : 'text-rose-300'}`}>{Math.round(result.winRate * 100)}%</div>
              {prev != null && (
                <div className="text-[11px] text-slate-500">
                  上次 {Math.round(prev * 100)}% {result.winRate > prev ? '↑' : result.winRate < prev ? '↓' : ''}
                </div>
              )}
            </div>
            <div className="rounded-xl bg-ink-900/60 p-2">
              <div className="text-[11px] text-slate-400">平均時長</div>
              <div className="text-2xl font-bold text-white tabular-nums">{result.avgTime.toFixed(1)}s</div>
            </div>
            <div className="rounded-xl bg-ink-900/60 p-2">
              <div className="text-[11px] text-slate-400">勝場剩血</div>
              <div className="text-2xl font-bold text-white tabular-nums">{Math.round(result.avgHpLeftWin * 100)}%</div>
            </div>
          </div>
          <h4 className="mt-4 mb-2 text-xs font-semibold text-slate-400">我方平均輸出 / 存活率</h4>
          <ul className="space-y-1.5">
            {result.units.map((u, i) => (
              <li key={i} className="flex items-center gap-2">
                <ChampionAvatar id={u.id} size={28} />
                <div className="min-w-0 flex-1">
                  <div className="flex justify-between text-[11px] text-slate-300">
                    <span className="truncate">{u.name}</span>
                    <span className="tabular-nums text-slate-400">
                      {Math.round(u.dealt)} · 存活 {Math.round(u.survive * 100)}%
                    </span>
                  </div>
                  <div className="mt-0.5 h-2 overflow-hidden rounded-full bg-ink-700">
                    <div className="h-full rounded-full bg-accent" style={{ width: `${(u.dealt / maxDealt) * 100}%` }} />
                  </div>
                </div>
              </li>
            ))}
          </ul>
          <h4 className="mt-4 mb-1 text-xs font-semibold text-slate-400">對手主要輸出</h4>
          <p className="text-xs text-slate-300">
            {result.enemyUnits
              .slice(0, 3)
              .map((e) => `${e.name} ${Math.round(e.dealt)}`)
              .join('、')}
          </p>
        </Card>
      )}
      <p className="flex gap-1 px-1 text-[11px] leading-relaxed text-slate-500">
        <Info size={12} className="mt-0.5 shrink-0" />
        有計算基礎數值、星級、裝備屬性、普攻暴擊、護甲魔抗、技能主要傷害與移動；羈絆只用通用加成估算，裝備特效、控場、護盾與海克斯都沒有計算。
        適合比較「同一套陣容換站位 / 換裝備」的差異，不適合判斷兩套不同陣容誰比較強。
      </p>
    </div>
  );
}

// ───────────────────────── 我的陣容（自訂組合） ─────────────────────────
export function MyCompsCard() {
  const board = usePlannerStore((s) => s.board);
  const level = usePlannerStore((s) => s.level);
  const setBoard = usePlannerStore((s) => s.setBoard);
  const setLevel = usePlannerStore((s) => s.setLevel);
  const mine = useCustomCompStore((s) => s.comps);
  const save = useCustomCompStore((s) => s.save);
  const remove = useCustomCompStore((s) => s.remove);
  const matches = useMatchStore((s) => s.matches);
  const [name, setName] = useState('');
  const [confirmId, setConfirmId] = useState<string | null>(null);
  const [saved, setSaved] = useState('');

  const onSave = () => {
    if (!board.length) return;
    const comp = boardToComp(name || `我的陣容 ${mine.length + 1}`, board, championById, itemById, level);
    save(comp);
    setSaved(`已儲存「${comp.name}」，可在陣容推薦中釘選`);
    setName('');
  };

  return (
    <Card title="我的陣容（自訂組合）" icon={<Bookmark size={18} className="text-sky-300" />}>
      <div className="flex gap-2">
        <input
          value={name}
          onChange={(e) => setName(e.target.value)}
          onKeyDown={(e) => e.key === 'Enter' && onSave()}
          placeholder={board.length ? '幫目前棋盤取個名字' : '先在棋盤排好陣容'}
          className="h-11 min-w-0 flex-1 rounded-xl bg-ink-900 px-3 text-sm text-white ring-1 ring-ink-600 outline-none focus:ring-accent"
        />
        <button
          type="button"
          onClick={onSave}
          disabled={!board.length}
          className="inline-flex h-11 shrink-0 items-center gap-1 rounded-xl bg-sky-500 px-3 text-sm font-bold text-white disabled:opacity-40"
        >
          <Save size={16} /> 儲存
        </button>
      </div>
      {saved && <p className="mt-1.5 text-xs text-emerald-300">{saved}</p>}
      <p className="mt-1.5 text-[11px] text-slate-500">會自動判斷主C（裝備最多）與主坦（坦裝最多的近戰）。存好後會出現在陣容推薦最前面，可以釘選、用賽中面板，戰績也會分開統計。</p>
      {mine.length > 0 && (
        <ul className="mt-3 space-y-1.5">
          {mine.map((c) => {
            const games = matches.filter((m) => m.compId === c.id);
            const avg = games.length ? games.reduce((s, m) => s + m.placement, 0) / games.length : null;
            const carry = c.champions.find((u) => u.role === 'carry');
            return (
              <li key={c.id} className="flex items-center gap-2 rounded-xl bg-ink-900/60 p-2">
                {carry ? <ChampionAvatar id={carry.id} size={32} highlight="carry" title={false} /> : <span className="h-8 w-8 rounded-lg bg-ink-700" />}
                <div className="min-w-0 flex-1">
                  <div className="truncate text-sm text-slate-100">{c.name}</div>
                  <div className="text-[11px] text-slate-500">
                    {c.champions.length} 隻 · {games.length ? `${games.length} 場、平均 ${avg!.toFixed(2)}` : '尚無戰績'}
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => {
                    setBoard(c.champions.filter((u) => u.row != null).map((u) => ({ id: u.id, star: u.star ?? 1, items: [...u.items], row: u.row!, col: u.col! })));
                    setLevel(Math.max(c.level ?? 0, c.champions.length));
                  }}
                  className="h-9 shrink-0 rounded-lg bg-ink-700 px-2.5 text-xs font-semibold hover:bg-accent hover:text-ink-900"
                >
                  載入
                </button>
                <PinButton comp={c} />
                <button
                  type="button"
                  onClick={() => (confirmId === c.id ? remove(c.id) : setConfirmId(c.id))}
                  onBlur={() => setConfirmId(null)}
                  className={`flex h-10 shrink-0 items-center justify-center rounded-lg px-2 text-xs ${confirmId === c.id ? 'bg-rose-600 text-white' : 'bg-ink-700 text-slate-400'}`}
                  aria-label={`刪除 ${c.name}`}
                >
                  {confirmId === c.id ? '確定刪除' : <Trash2 size={16} />}
                </button>
              </li>
            );
          })}
        </ul>
      )}
    </Card>
  );
}
