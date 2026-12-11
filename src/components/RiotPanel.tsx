import { useState } from 'react';
import { CloudDownload, ExternalLink, Eye, EyeOff, Loader2, Swords } from 'lucide-react';
import { champions, comps, items, traits } from '../data';
import { usePlannerStore } from '../store/usePlannerStore';
import { useMatchStore } from '../store/useMatchStore';
import { fetchRecentMatches, parseRiotId, PLATFORMS, toMatchRecord } from '../utils/riot';
import { Card } from './planner/Panels';

/** App 內的 Riot API 通道：玩家自己的 Key + Riot ID → 抓最近的 TFT 對戰並匯入戰績 */
export function RiotPanel() {
  const riot = usePlannerStore((s) => s.riot);
  const setRiot = usePlannerStore((s) => s.setRiot);
  const matches = useMatchStore((s) => s.matches);
  const importAll = useMatchStore((s) => s.importAll);
  const [show, setShow] = useState(false);
  const [busy, setBusy] = useState(false);
  const [progress, setProgress] = useState('');
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null);

  const idOk = !!parseRiotId(riot.riotId);
  const ready = riot.apiKey.startsWith('RGAPI-') && idOk;

  const sync = async () => {
    setBusy(true);
    setMsg(null);
    setProgress('查詢帳號…');
    try {
      const have = new Set(matches.filter((m) => m.id.startsWith('riot:')).map((m) => m.id.slice(5)));
      const { puuid, matches: list } = await fetchRecentMatches({
        key: riot.apiKey,
        riotId: riot.riotId,
        platform: riot.platform,
        count: 20,
        skipIds: have,
        onProgress: (d, t) => setProgress(`下載對戰 ${d}/${t}…`),
      });
      const records = list.map((m) => toMatchRecord(m, puuid, { champions, items, comps, traits })).filter((x): x is NonNullable<typeof x> => Boolean(x));
      const n = importAll(records);
      setRiot({ lastSync: new Date().toISOString() });
      setMsg({ ok: true, text: n ? `已匯入 ${n} 場新對戰到「我的戰績」` : '沒有新的對戰（最近 20 場都已匯入）' });
    } catch (e) {
      setMsg({ ok: false, text: (e as Error).message });
    } finally {
      setBusy(false);
      setProgress('');
    }
  };

  return (
    <Card title="Riot 對戰紀錄通道" icon={<Swords size={18} className="text-rose-300" />}>
      <p className="mb-3 text-xs leading-relaxed text-slate-400">
        填入你自己的 Riot API Key 與 Riot ID，就能自動抓最近 20 場 TFT 對戰（名次、等級、棋子星級、裝備）匯入戰績。只讀取已結束的對局，Key 只存在這台裝置。
      </p>
      <label className="mb-1 block text-[11px] text-slate-400">Riot API Key</label>
      <div className="flex h-11 items-center rounded-xl bg-ink-900 ring-1 ring-ink-600 focus-within:ring-accent">
        <input
          type={show ? 'text' : 'password'}
          value={riot.apiKey}
          onChange={(e) => setRiot({ apiKey: e.target.value.trim() })}
          placeholder="RGAPI-xxxxxxxx-…"
          autoComplete="off"
          spellCheck={false}
          className="h-full w-full min-w-0 bg-transparent px-3 text-sm text-white outline-none"
        />
        <button type="button" onClick={() => setShow(!show)} className="h-11 w-11 shrink-0 text-slate-400" aria-label={show ? '隱藏' : '顯示'}>
          {show ? <EyeOff size={18} /> : <Eye size={18} />}
        </button>
      </div>
      <a
        href="https://developer.riotgames.com/"
        target="_blank"
        rel="noreferrer"
        className="mt-1 inline-flex items-center gap-1 text-[11px] text-accent hover:underline"
      >
        到 Riot Developer Portal 登入取得 Key <ExternalLink size={11} />
      </a>
      <div className="mt-3 grid grid-cols-[minmax(0,1fr)_auto] gap-2">
        <div>
          <label className="mb-1 block text-[11px] text-slate-400">Riot ID（名字#標籤）</label>
          <input
            value={riot.riotId}
            onChange={(e) => setRiot({ riotId: e.target.value })}
            placeholder="例如 小明#TW2"
            className={`h-11 w-full rounded-xl bg-ink-900 px-3 text-sm text-white ring-1 outline-none focus:ring-accent ${riot.riotId && !idOk ? 'ring-rose-500' : 'ring-ink-600'}`}
          />
        </div>
        <div>
          <label className="mb-1 block text-[11px] text-slate-400">伺服器</label>
          <select
            value={riot.platform}
            onChange={(e) => setRiot({ platform: e.target.value })}
            className="h-11 rounded-xl bg-ink-900 px-2 text-sm text-white ring-1 ring-ink-600 outline-none focus:ring-accent"
          >
            {PLATFORMS.map((p) => (
              <option key={p.id} value={p.id}>
                {p.name}
              </option>
            ))}
          </select>
        </div>
      </div>
      <button
        type="button"
        onClick={sync}
        disabled={!ready || busy}
        className="mt-3 inline-flex h-12 w-full items-center justify-center gap-2 rounded-xl bg-rose-500 font-bold text-white disabled:opacity-40"
      >
        {busy ? <Loader2 size={18} className="animate-spin" /> : <CloudDownload size={18} />}
        {busy ? progress || '同步中…' : '抓取最近 20 場並匯入戰績'}
      </button>
      {msg && <p className={`mt-2 text-xs ${msg.ok ? 'text-emerald-300' : 'text-rose-300'}`}>{msg.text}</p>}
      <p className="mt-2 text-[11px] leading-relaxed text-slate-500">
        {riot.lastSync ? `上次同步：${new Date(riot.lastSync).toLocaleString('zh-TW', { hour12: false })}。` : ''}
        開發用 Key 每 24 小時失效，失效時重新到 Portal 產生後貼上即可；長期使用可在 Portal 申請 Personal API Key。站位資料 Riot 不提供，匯入時會自動擺位。
      </p>
    </Card>
  );
}
