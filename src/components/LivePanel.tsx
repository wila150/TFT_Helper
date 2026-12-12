import { useEffect, useMemo, useRef, useState } from 'react';
import { Bot, Camera, ClipboardPaste, Loader2, RotateCcw, Users } from 'lucide-react';
import type { BoardUnit, Comp } from '../types';
import { boardChampions, championById, comps, completedItems, itemById, items as allItems } from '../data';
import { usePlannerStore } from '../store/usePlannerStore';
import { useTftStore } from '../store/useTftStore';
import { predict, matchComp } from '../utils/predict';
import { compareLevelPlans } from '../utils/odds';
import { useAccount } from '../cloud/useAccount';
import { callAi, extractJson, fileToAiImage, LIVE_PROMPT, VISION_PROMPT, type AiImage } from '../utils/ai';
import { getCraftableItems } from '../utils/itemMatcher';
import { ChampionAvatar, ItemIcon } from './icons';

const COPIES = [0, 1, 3, 9];

function MiniStepper({ label, value, onChange, min, max, step = 1 }: { label: string; value: number; onChange: (v: number) => void; min: number; max: number; step?: number }) {
  return (
    <div className="flex h-10 items-center rounded-xl bg-ink-900 ring-1 ring-ink-600">
      <button type="button" onClick={() => onChange(Math.max(min, value - step))} className="h-10 w-9 text-lg text-slate-300 active:bg-ink-700" aria-label={`${label} 減少`}>
        −
      </button>
      <span className="min-w-14 text-center text-sm whitespace-nowrap text-slate-200">
        {label} <b className="text-white tabular-nums">{value}</b>
      </span>
      <button type="button" onClick={() => onChange(Math.min(max, value + step))} className="h-10 w-9 text-lg text-slate-300 active:bg-ink-700" aria-label={`${label} 增加`}>
        +
      </button>
    </div>
  );
}

/** 找一個空格（依射程放前 / 後排） */
function freeCell(board: BoardUnit[], ranged: boolean) {
  const taken = new Set(board.map((u) => `${u.row},${u.col}`));
  for (const r of ranged ? [3, 2, 1, 0] : [0, 1, 2, 3]) for (const c of [3, 2, 4, 1, 5, 0, 6]) if (!taken.has(`${r},${c}`)) return { row: r, col: c };
  return { row: 0, col: 0 };
}

/** 賽中快速面板：從釘選陣容一鍵帶入、截圖辨識、問 AI */
export function LivePanel({ comp }: { comp: Comp }) {
  const board = usePlannerStore((s) => s.board);
  const setBoard = usePlannerStore((s) => s.setBoard);
  const level = usePlannerStore((s) => s.level);
  const setLevel = usePlannerStore((s) => s.setLevel);
  const gold = usePlannerStore((s) => s.odds.gold);
  const setOdds = usePlannerStore((s) => s.setOdds);
  const tables = usePlannerStore((s) => s.tables);
  const signedIn = useAccount((s) => Boolean(s.user));
  const selected = useTftStore((s) => s.selectedComponents);

  const [busy, setBusy] = useState<'' | 'vision' | 'ask'>('');
  const [msg, setMsg] = useState('');
  const [answer, setAnswer] = useState('');
  const fileRef = useRef<HTMLInputElement>(null);

  const onBoard = (id: string) => board.find((u) => u.id === id);

  /** 點頭像：未上場 → 1★ → 2★ → 3★ → 未上場 */
  const cycle = (id: string) => {
    const u = onBoard(id);
    const cu = comp.champions.find((x) => x.id === id);
    if (!u) {
      const taken = board.some((b) => b.row === cu?.row && b.col === cu?.col);
      const cell = cu?.row != null && cu.col != null && !taken ? { row: cu.row, col: cu.col } : freeCell(board, (championById.get(id)?.range ?? 1) > 1);
      setBoard([...board, { id, star: 1, items: [], ...cell }]);
    } else if (u.star < 3) setBoard(board.map((b) => (b === u ? { ...b, star: b.star + 1 } : b)));
    else setBoard(board.filter((b) => b !== u));
  };

  const toggleItem = (unitId: string, itemId: string) => {
    const u = onBoard(unitId);
    if (!u) return;
    const has = u.items.includes(itemId);
    setBoard(board.map((b) => (b === u ? { ...b, items: has ? b.items.filter((i) => i !== itemId) : [...b.items, itemId].slice(0, 3) } : b)));
  };

  const loadAll = () => setBoard(comp.champions.filter((u) => u.row != null).map((u) => ({ id: u.id, star: u.star ?? 2, items: [...u.items], row: u.row!, col: u.col! })));

  const pred = useMemo(() => predict(board, comps), [board]);
  const match = useMemo(() => matchComp(board, comp), [board, comp]);
  const carry = comp.champions.find((u) => u.role === 'carry');
  const carryOnBoard = carry ? onBoard(carry.id) : undefined;
  const carryChamp = carry ? championById.get(carry.id) : undefined;

  // 追主C升星
  const chase = useMemo(() => {
    if (!carryChamp || carryChamp.cost > 5) return null;
    const star = carryOnBoard?.star ?? 0;
    if (star >= 3) return null;
    const goal = star >= 2 ? 9 : 3;
    const distinct = boardChampions.filter((c) => c.cost === carryChamp.cost && !c.unlock).length || 10;
    const res = compareLevelPlans(
      { level, xp: 0, gold, cost: carryChamp.cost, owned: COPIES[star], goal, othersHold: 0, sameCostTaken: 0, distinct, reserve: 0 },
      tables,
      5000,
    );
    return { goal, res };
  }, [carryChamp, carryOnBoard?.star, level, gold, tables]);

  // ── 截圖辨識 ──
  const recognize = async (image: AiImage) => {
    if (!signedIn) {
      setMsg('請先到「覆盤 → 帳號」登入 Google，才能使用免費 AI');
      return;
    }
    setBusy('vision');
    setMsg('辨識中…');
    try {
      const names = boardChampions.map((c) => `${c.name}(${c.cost}費/${c.traits.join('/')})`).join('、');
      const target = comp.champions.map((u) => championById.get(u.id)?.name).filter(Boolean).join('、');
      const itemNames = completedItems.map((i) => i.name).join('、');
      const text = await callAi({
        system: VISION_PROMPT,
        maxTokens: 800,
        json: true,
        image,
        prompt: `英雄清單（名稱(費用/羈絆)）：${names}\n裝備清單：${itemNames}\n玩家目前追的陣容（場上很可能有其中幾隻）：${target}\n請辨識這張截圖。`,
      });
      const data = extractJson<{ level?: number | null; gold?: number | null; reason?: string; units?: { name: string; star?: number; items?: string[] }[] }>(text);
      if (!data) throw new Error(`AI 的回覆無法解讀，請再試一次（AI 回：${text.slice(0, 60) || '空白'}…）`);
      if (!data.units?.length)
        throw new Error(
          data.reason
            ? `AI 說截圖裡看不到你的棋盤：${data.reason}。請截「準備階段」整個畫面`
            : '沒有辨識到棋子。請截「準備階段」整個遊戲畫面（要看得到自己的棋盤），不要只截局部',
        );
      const byName = new Map(boardChampions.map((c) => [c.name, c]));
      const itemByName = new Map(completedItems.map((i) => [i.name, i]));
      const next: BoardUnit[] = [];
      let missed = 0;
      for (const u of data.units) {
        const c = byName.get(u.name) ?? boardChampions.find((x) => u.name.includes(x.name) || x.name.includes(u.name));
        if (!c || next.some((n) => n.id === c.id)) {
          missed++;
          continue;
        }
        const cu = comp.champions.find((x) => x.id === c.id);
        const taken = next.some((n) => n.row === cu?.row && n.col === cu?.col);
        const cell = cu?.row != null && cu.col != null && !taken ? { row: cu.row, col: cu.col } : freeCell(next, c.range > 1);
        const its = (u.items ?? []).map((n) => itemByName.get(n)?.id).filter((x): x is string => Boolean(x)).slice(0, 3);
        next.push({ id: c.id, star: Math.min(3, Math.max(1, Number(u.star) || 1)), items: its, ...cell });
      }
      setBoard(next);
      if (data.level && data.level >= 1 && data.level <= 10) setLevel(data.level);
      if (data.gold != null && data.gold >= 0) setOdds({ gold: Math.min(200, Math.round(data.gold)) });
      setMsg(`已帶入 ${next.length} 隻${missed ? `（${missed} 隻無法對應，請手動補）` : ''}，請確認星級與裝備`);
    } catch (e) {
      setMsg(`辨識失敗：${(e as Error).message}`);
    } finally {
      setBusy('');
    }
  };

  // 電腦：Win+Shift+S 後直接 Ctrl+V
  useEffect(() => {
    const onPaste = (e: ClipboardEvent) => {
      const file = [...(e.clipboardData?.files ?? [])].find((f) => f.type.startsWith('image/'));
      if (!file) return;
      e.preventDefault();
      fileToAiImage(file).then(recognize);
    };
    window.addEventListener('paste', onPaste);
    return () => window.removeEventListener('paste', onPaste);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [signedIn, comp, board]);

  // ── 一鍵問 AI ──
  const ask = async () => {
    if (!signedIn) {
      setMsg('請先到「覆盤 → 帳號」登入 Google，才能使用免費 AI');
      return;
    }
    setBusy('ask');
    setAnswer('');
    try {
      const counts: Record<string, number> = {};
      selected.forEach((id) => (counts[id] = (counts[id] ?? 0) + 1));
      const comps_ = Object.entries(counts)
        .map(([id, n]) => `${itemById.get(id)?.name ?? id}×${n}`)
        .join('、');
      const craft = getCraftableItems(selected, allItems)
        .map((c) => c.item.name)
        .join('、');
      const boardText = board.map((u) => `${championById.get(u.id)?.name}${u.star}★${u.items.length ? `（${u.items.map((i) => itemById.get(i)?.name).join('、')}）` : ''}`).join('、');
      const missing = match.missingUnits.map((u) => championById.get(u.id)?.name).join('、');
      const carryItems = carry?.items.map((i) => itemById.get(i)?.name).join('、');
      const prompt = `【等級】${level}　【金幣】${gold}
【目標陣容】${comp.name}（主C ${carryChamp?.name ?? '—'}，三神裝：${carryItems ?? '—'}）
【目前場上】${boardText || '（未填）'}
【還缺】${missing || '無'}
【手上散件】${comps_ || '無'}　【可合成】${craft || '無'}
【工具預估】平均名次 ${pred.placement.toFixed(2)}${chase ? `；追主C ${chase.goal === 9 ? '3★' : '2★'}：${chase.res.map((r) => `${r.level}級 ${Math.round(r.pHit * 100)}%`).join('、')}` : ''}
請給這回合可以考慮的 2～3 個選項（散件怎麼合、要不要搜牌或升級、擺位注意）。`;
      const text = await callAi({ system: LIVE_PROMPT, maxTokens: 500, prompt });
      setAnswer(text);
    } catch (e) {
      setAnswer(`錯誤：${(e as Error).message}`);
    } finally {
      setBusy('');
    }
  };

  return (
    <section className="rounded-2xl bg-ink-800 p-3 ring-1 ring-accent/40 short:p-2">
      <div className="mb-2 flex flex-wrap items-center gap-2">
        <h3 className="mr-auto text-sm font-bold whitespace-nowrap text-white short:hidden">賽中快速面板</h3>
        <MiniStepper label="等級" value={level} min={1} max={10} onChange={setLevel} />
        <MiniStepper label="金幣" value={gold} min={0} max={200} step={2} onChange={(g) => setOdds({ gold: g })} />
      </div>

      {/* 一鍵帶入：點頭像切換星級 */}
      <div className="mb-1 flex items-center justify-between gap-2 text-[11px] text-slate-400">
        <span className="min-w-0">點頭像切換：上場 → 2★ → 3★ → 下場</span>
        <span className="flex shrink-0 gap-1 whitespace-nowrap">
          <button type="button" onClick={loadAll} className="inline-flex items-center gap-1 rounded-md bg-ink-700 px-2 py-1 text-slate-200">
            <Users size={12} /> 全部帶入
          </button>
          <button type="button" onClick={() => setBoard([])} className="inline-flex items-center gap-1 rounded-md bg-ink-700 px-2 py-1 text-slate-200">
            <RotateCcw size={12} /> 清空
          </button>
        </span>
      </div>
      <div className="grid grid-cols-[repeat(auto-fill,minmax(52px,1fr))] gap-1.5" data-tour="live-avatars">
        {comp.champions.map((cu) => {
          const u = onBoard(cu.id);
          return (
            <button key={cu.id} type="button" data-tour={cu.role === 'carry' ? 'live-avatar' : undefined} onClick={() => cycle(cu.id)} className={`animate-pop relative flex flex-col items-center rounded-xl p-1 ${u ? 'bg-accent/15' : 'opacity-40 grayscale'}`}>
              <ChampionAvatar id={cu.id} size={44} highlight={cu.role} star={u?.star} title={false} />
              <span className="mt-1 w-full truncate text-center text-[10px] text-slate-300">{championById.get(cu.id)?.name}</span>
            </button>
          );
        })}
      </div>

      {/* 主C / 主坦裝備：點一下標記已做出 */}
      <div className="mt-2 space-y-1">
        {comp.champions
          .filter((u) => u.role && u.items.length)
          .map((cu) => {
            const u = onBoard(cu.id);
            return (
              <div key={cu.id} className="flex items-center gap-1.5">
                <span className="w-14 shrink-0 truncate text-[11px] text-slate-400">{championById.get(cu.id)?.name}</span>
                {cu.items.map((id, i) => {
                  const done = u?.items.includes(id);
                  return (
                    <button
                      key={i}
                      type="button"
                      disabled={!u}
                      onClick={() => toggleItem(cu.id, id)}
                      className={`rounded-md ${done ? 'ring-2 ring-emerald-400' : 'opacity-40'} disabled:opacity-20`}
                      title={`${itemById.get(id)?.name}（點一下標記已做出）`}
                    >
                      <ItemIcon id={id} size={30} />
                    </button>
                  );
                })}
              </div>
            );
          })}
      </div>

      {/* 即時結果 */}
      {board.length > 0 && (
        <div className="mt-3 grid grid-cols-2 gap-2 sm:grid-cols-3" data-tour="live-results">
          <div className="rounded-xl bg-ink-900/70 p-2">
            <div className="text-[10px] text-slate-400">預估名次 / 前四</div>
            <div className="text-lg font-black text-white tabular-nums">
              {pred.placement.toFixed(2)} <span className="text-sm font-semibold text-slate-300">{Math.round(pred.top4 * 100)}%</span>
            </div>
          </div>
          <div className="rounded-xl bg-ink-900/70 p-2">
            <div className="text-[10px] text-slate-400">本陣容完成度</div>
            <div className="text-lg font-black text-white tabular-nums">{Math.round(match.completeness * 100)}%</div>
            {match.missingUnits.length > 0 && (
              <div className="truncate text-[10px] text-slate-500">缺 {match.missingUnits.map((u) => championById.get(u.id)?.name).join('、')}</div>
            )}
          </div>
          {chase && (
            <div className="col-span-2 rounded-xl bg-ink-900/70 p-2 sm:col-span-1">
              <div className="truncate text-[10px] text-slate-400">
                追 {carryChamp?.name} {chase.goal === 9 ? '3★' : '2★'}（{gold} 金）
              </div>
              <div className="flex gap-2 text-sm tabular-nums">
                {chase.res.map((r) => (
                  <span key={r.level} className={r.feasible ? 'text-slate-100' : 'text-slate-600'}>
                    {r.level}級 <b>{r.feasible ? `${Math.round(r.pHit * 100)}%` : '—'}</b>
                  </span>
                ))}
              </div>
            </div>
          )}
        </div>
      )}

      {/* 截圖辨識 / 問 AI */}
      <div className="mt-3 flex flex-wrap gap-2">
        <button
          type="button"
          onClick={() => fileRef.current?.click()}
          disabled={!!busy}
          className="inline-flex h-11 flex-1 items-center justify-center gap-1.5 rounded-xl bg-ink-700 px-3 text-sm font-semibold text-slate-100 hover:bg-ink-600 disabled:opacity-50"
        >
          {busy === 'vision' ? <Loader2 size={16} className="animate-spin" /> : <Camera size={16} />} 截圖辨識
        </button>
        <button
          type="button"
          onClick={ask}
          disabled={!!busy}
          className="inline-flex h-11 flex-1 items-center justify-center gap-1.5 rounded-xl bg-linear-to-r from-accent-2 to-accent px-3 text-sm font-bold text-ink-900 disabled:opacity-50"
        >
          {busy === 'ask' ? <Loader2 size={16} className="animate-spin" /> : <Bot size={16} />} 問 AI
        </button>
        <input
          ref={fileRef}
          type="file"
          accept="image/*"
          hidden
          onChange={async (e) => {
            const f = e.target.files?.[0];
            e.target.value = '';
            if (f) recognize(await fileToAiImage(f));
          }}
        />
      </div>
      <p className="mt-1.5 flex items-center gap-1 text-[10px] text-slate-500 short:hidden">
        <ClipboardPaste size={11} /> 電腦：Win+Shift+S 截圖後，回到這頁按 Ctrl+V 即可辨識。手機：先截圖，再按「截圖辨識」選圖。
      </p>
      {msg && <p className="mt-2 text-xs text-amber-200">{msg}</p>}
      {answer && <div className="mt-2 rounded-xl bg-ink-900/70 p-2.5 text-sm leading-relaxed whitespace-pre-wrap text-slate-200">{answer}</div>}
    </section>
  );
}
