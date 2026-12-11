import { useMemo, useState } from 'react';
import { ChevronDown, Coins, Info, RotateCcw } from 'lucide-react';
import { boardChampions, championById } from '../../data';
import { usePlannerStore } from '../../store/usePlannerStore';
import { compareLevelPlans, DEFAULT_TABLES, perShopChance, type SimResult } from '../../utils/odds';
import { ChampionAvatar } from '../icons';
import { ChampionPicker } from './Pickers';
import { Card } from './Panels';

function Stepper({ label, value, onChange, min = 0, max = 200, step = 1, hint }: { label: string; value: number; onChange: (v: number) => void; min?: number; max?: number; step?: number; hint?: string }) {
  const clamp = (v: number) => Math.min(max, Math.max(min, v));
  return (
    <label className="block">
      <span className="mb-1 block text-[11px] text-slate-400">
        {label}
        {hint && <span className="ml-1 text-slate-600">{hint}</span>}
      </span>
      <div className="flex h-11 items-center rounded-xl bg-ink-900 ring-1 ring-ink-600 focus-within:ring-accent">
        <button type="button" onClick={() => onChange(clamp(value - step))} className="h-11 w-11 shrink-0 text-lg text-slate-300 active:bg-ink-700" aria-label={`${label} 減少`}>
          −
        </button>
        <input
          inputMode="numeric"
          value={value}
          onChange={(e) => {
            const n = Number(e.target.value.replace(/\D/g, ''));
            if (!Number.isNaN(n)) onChange(clamp(n));
          }}
          className="h-full w-full min-w-0 bg-transparent text-center text-base font-semibold text-white tabular-nums outline-none"
        />
        <button type="button" onClick={() => onChange(clamp(value + step))} className="h-11 w-11 shrink-0 text-lg text-slate-300 active:bg-ink-700" aria-label={`${label} 增加`}>
          +
        </button>
      </div>
    </label>
  );
}

const PLAN_LABEL = (r: SimResult, base: number) => (r.level === base ? `維持 ${r.level} 級` : `升到 ${r.level} 級`);

/** 累積命中機率曲線（花費金幣 → 機率） */
function HitCurve({ results }: { results: SimResult[] }) {
  const W = 320;
  const H = 120;
  const colors = ['#22d3ee', '#f5c451', '#a855f7'];
  const maxGold = Math.max(10, ...results.map((r) => (r.cumulative.length - 1) * 2 + r.levelCost));
  return (
    <svg viewBox={`0 0 ${W} ${H + 18}`} className="mx-auto block w-full max-w-md" role="img" aria-label="花費金幣與命中機率曲線">
      {[0, 0.25, 0.5, 0.75, 1].map((p) => (
        <g key={p}>
          <line x1={28} x2={W} y1={H - p * H + 2} y2={H - p * H + 2} stroke="#263049" strokeWidth={1} />
          <text x={0} y={H - p * H + 6} fontSize={9} fill="#64748b">
            {p * 100}%
          </text>
        </g>
      ))}
      {results.map((r, i) => {
        if (!r.feasible) return null;
        const pts = r.cumulative.map((p, k) => `${28 + ((r.levelCost + k * 2) / maxGold) * (W - 30)},${H - p * H + 2}`);
        return <polyline key={r.level} points={pts.join(' ')} fill="none" stroke={colors[i]} strokeWidth={2.2} strokeLinejoin="round" />;
      })}
      <text x={28} y={H + 16} fontSize={9} fill="#64748b">
        0 金
      </text>
      <text x={W - 2} y={H + 16} fontSize={9} fill="#64748b" textAnchor="end">
        {maxGold} 金（含升級花費）
      </text>
    </svg>
  );
}

export function OddsPanel() {
  const odds = usePlannerStore((s) => s.odds);
  const setOdds = usePlannerStore((s) => s.setOdds);
  const tables = usePlannerStore((s) => s.tables);
  const setTables = usePlannerStore((s) => s.setTables);
  const [pick, setPick] = useState(false);
  const [showTable, setShowTable] = useState(false);
  const champ = odds.championId ? championById.get(odds.championId) : null;

  // 同費用可直接抽到的英雄數（排除需解鎖的）
  const distinctFor = (cost: number) => boardChampions.filter((c) => c.cost === cost && !c.unlock).length || 10;

  const results = useMemo(() => compareLevelPlans(odds, tables, 12000), [odds, tables]);
  const best = results.reduce((a, b) => (b.pHit > a.pHit ? b : a), results[0]);
  const shop = perShopChance(odds, odds.level, tables);
  const colors = ['text-accent', 'text-gold', 'text-purple-300'];

  return (
    <div className="space-y-3">
      <Card title="搜牌 / 升級機率" icon={<Coins size={18} className="text-gold" />}>
        <div className="mb-3 flex items-center gap-3">
          <button type="button" onClick={() => setPick(true)} className="flex min-w-0 flex-1 items-center gap-2 rounded-xl bg-ink-900 p-2 text-left ring-1 ring-ink-600 hover:ring-accent">
            {champ ? <ChampionAvatar id={champ.id} size={40} /> : <span className="flex h-10 w-10 items-center justify-center rounded-lg bg-ink-700 text-xs text-slate-400">?</span>}
            <div className="min-w-0">
              <div className="truncate text-sm font-semibold text-white">{champ ? champ.name : '選擇目標英雄'}</div>
              <div className="text-[11px] text-slate-400">
                {odds.cost} 費 · 牌庫每隻 {tables.pool[odds.cost - 1]} 張 · 同費 {odds.distinct} 隻
              </div>
            </div>
          </button>
          <div className="flex overflow-hidden rounded-xl ring-1 ring-ink-600">
            {[
              { l: '2★', g: 3 },
              { l: '3★', g: 9 },
            ].map((o) => (
              <button key={o.l} type="button" onClick={() => setOdds({ goal: o.g })} className={`h-12 px-3 text-sm font-bold ${odds.goal === o.g ? 'bg-gold text-ink-900' : 'bg-ink-900 text-slate-300'}`}>
                {o.l}
              </button>
            ))}
          </div>
        </div>
        {champ?.unlock && <p className="mb-3 rounded-lg bg-amber-500/10 px-2 py-1.5 text-[11px] text-amber-200">需解鎖：{champ.unlock.join('；')}。解鎖前不會出現在商店。</p>}

        <div className="grid grid-cols-2 gap-2 sm:grid-cols-3">
          <Stepper label="目前等級" value={odds.level} min={1} max={10} onChange={(level) => setOdds({ level })} />
          <Stepper label="目前經驗" value={odds.xp} max={80} step={2} onChange={(xp) => setOdds({ xp })} />
          <Stepper label="金幣" value={odds.gold} max={200} onChange={(gold) => setOdds({ gold })} />
          <Stepper label="已擁有張數" hint="1★=1" value={odds.owned} max={9} onChange={(owned) => setOdds({ owned })} />
          <Stepper label="對手持有" hint="同一隻" value={odds.othersHold} max={tables.pool[odds.cost - 1]} onChange={(othersHold) => setOdds({ othersHold })} />
          <Stepper label="保留金幣" hint="不花" value={odds.reserve} max={100} step={10} onChange={(reserve) => setOdds({ reserve })} />
        </div>
        <details className="mt-2 text-xs text-slate-400">
          <summary className="cursor-pointer py-1">進階：同費用被拿走的張數 / 英雄數</summary>
          <div className="mt-2 grid grid-cols-2 gap-2">
            <Stepper label="同費其他英雄被拿走" value={odds.sameCostTaken} max={150} onChange={(sameCostTaken) => setOdds({ sameCostTaken })} />
            <Stepper label="同費可抽英雄數" value={odds.distinct} min={1} max={20} onChange={(distinct) => setOdds({ distinct })} />
          </div>
        </details>
      </Card>

      <Card title="方案比較（由你決定）">
        <div className="grid gap-2 sm:grid-cols-3">
          {results.map((r, i) => (
            <div key={r.level} className={`rounded-xl p-3 ring-1 ${r === best && r.pHit > 0 ? 'bg-ink-900 ring-accent/60' : 'bg-ink-900/60 ring-ink-700'}`}>
              <div className={`text-sm font-bold ${colors[i]}`}>{PLAN_LABEL(r, odds.level)}</div>
              {r.feasible ? (
                <>
                  <div className="mt-1 text-3xl font-black text-white tabular-nums">{Math.round(r.pHit * 100)}%</div>
                  <div className="text-[11px] text-slate-400">
                    {r.levelCost ? `升級花 ${r.levelCost} 金 · ` : ''}約可搜 {Math.max(0, Math.floor((odds.gold - r.levelCost - odds.reserve) / 2))} 次
                  </div>
                  <div className="text-[11px] text-slate-400">命中時平均剩 {Math.round(r.avgGoldLeftOnHit)} 金 · 平均找到 {r.avgFound.toFixed(1)} 張</div>
                </>
              ) : (
                <div className="mt-2 text-sm text-slate-500">金幣不足以升級</div>
              )}
            </div>
          ))}
        </div>
        <div className="mt-3">
          <HitCurve results={results} />
          <div className="mt-1 flex justify-center gap-3 text-[11px]">
            {results.map((r, i) => (
              <span key={r.level} className={colors[i]}>
                ━ {PLAN_LABEL(r, odds.level)}
              </span>
            ))}
          </div>
        </div>
        <p className="mt-1 text-[11px] text-slate-500">
          目前等級每次商店至少出現 1 張的機率約 {Math.round(shop * 100)}%。曲線顯示花多少金幣時的累積命中機率。
        </p>
      </Card>

      <Card
        title="機率表（可修改）"
        right={
          <button type="button" onClick={() => setShowTable(!showTable)} className="inline-flex items-center gap-1 text-xs text-slate-400">
            {showTable ? '收合' : '展開'} <ChevronDown size={14} className={showTable ? 'rotate-180' : ''} />
          </button>
        }
      >
        <p className="flex gap-1 text-[11px] leading-relaxed text-slate-500">
          <Info size={12} className="mt-0.5 shrink-0" />
          Set 19 官方商店機率尚未公開，目前預設使用 Set 18 / 近期通用數值；升級經驗 7→8 為 60（Set 19）。若官方公布，可直接在下表修改。
        </p>
        {showTable && (
          <div className="mt-3 overflow-x-auto">
            <table className="w-full text-center text-xs tabular-nums">
              <thead className="text-slate-400">
                <tr>
                  <th className="py-1 text-left">等級</th>
                  {[1, 2, 3, 4, 5].map((c) => (
                    <th key={c}>{c} 費</th>
                  ))}
                  <th>升下一級</th>
                </tr>
              </thead>
              <tbody>
                {Object.keys(tables.odds).map((lv) => {
                  const L = Number(lv);
                  return (
                    <tr key={lv} className={L === odds.level ? 'bg-accent/10' : ''}>
                      <td className="py-0.5 text-left text-slate-300">{lv}</td>
                      {tables.odds[L].map((p, ci) => (
                        <td key={ci}>
                          <input
                            value={p}
                            inputMode="numeric"
                            onChange={(e) => {
                              const v = Number(e.target.value.replace(/\D/g, '')) || 0;
                              const next = { ...tables.odds, [L]: tables.odds[L].map((x, j) => (j === ci ? v : x)) };
                              setTables({ ...tables, odds: next });
                            }}
                            className="h-8 w-11 rounded bg-ink-900 text-center text-white ring-1 ring-ink-700 outline-none focus:ring-accent"
                          />
                        </td>
                      ))}
                      <td className="text-slate-400">{tables.xpToNext[L] ?? '—'}</td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
            <div className="mt-2 flex items-center gap-2 text-xs text-slate-400">
              牌庫：
              {tables.pool.map((n, i) => (
                <input
                  key={i}
                  value={n}
                  inputMode="numeric"
                  aria-label={`${i + 1} 費牌庫`}
                  onChange={(e) => {
                    const v = Number(e.target.value.replace(/\D/g, '')) || 1;
                    setTables({ ...tables, pool: tables.pool.map((x, j) => (j === i ? v : x)) });
                  }}
                  className="h-8 w-11 rounded bg-ink-900 text-center text-white ring-1 ring-ink-700 outline-none focus:ring-accent"
                />
              ))}
              <button type="button" onClick={() => setTables(DEFAULT_TABLES)} className="ml-auto inline-flex items-center gap-1 rounded-lg bg-ink-700 px-2 py-1 hover:bg-ink-600">
                <RotateCcw size={12} /> 還原預設
              </button>
            </div>
          </div>
        )}
      </Card>

      {pick && (
        <ChampionPicker
          title="選擇想追的英雄"
          onClose={() => setPick(false)}
          onPick={(id) => {
            const c = championById.get(id);
            if (c) setOdds({ championId: id, cost: c.cost, distinct: distinctFor(c.cost) });
            setPick(false);
          }}
        />
      )}
    </div>
  );
}
