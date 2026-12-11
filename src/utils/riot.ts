/**
 * Riot API 通道（瀏覽器直接呼叫，使用玩家自己的 API Key；Key 只存在本機）
 * 只讀取玩家自己的對戰紀錄（賽後資料），不讀即時對局。
 */
import type { BoardUnit, Champion, Comp, Item } from '../types';
import type { MatchRecord } from '../store/useMatchStore';
import { matchComp } from './predict';

export const PLATFORMS: { id: string; name: string; account: string; match: string }[] = [
  { id: 'tw2', name: '台灣 TW', account: 'asia', match: 'sea' },
  { id: 'kr', name: '韓國 KR', account: 'asia', match: 'asia' },
  { id: 'jp1', name: '日本 JP', account: 'asia', match: 'asia' },
  { id: 'sg2', name: '新加坡 SG', account: 'asia', match: 'sea' },
  { id: 'vn2', name: '越南 VN', account: 'asia', match: 'sea' },
  { id: 'th2', name: '泰國 TH', account: 'asia', match: 'sea' },
  { id: 'ph2', name: '菲律賓 PH', account: 'asia', match: 'sea' },
  { id: 'oc1', name: '大洋洲 OCE', account: 'americas', match: 'sea' },
  { id: 'na1', name: '北美 NA', account: 'americas', match: 'americas' },
  { id: 'euw1', name: '西歐 EUW', account: 'europe', match: 'europe' },
];

export class RiotError extends Error {
  constructor(
    message: string,
    public status: number,
  ) {
    super(message);
  }
}

async function riotGet<T>(url: string, key: string): Promise<T> {
  const res = await fetch(url, { headers: { 'X-Riot-Token': key } });
  if (res.ok) return (await res.json()) as T;
  const msg =
    res.status === 401 || res.status === 403
      ? 'API Key 無效或已過期（開發用 Key 每 24 小時會失效，請到 Developer Portal 重新產生）'
      : res.status === 404
        ? '找不到這個 Riot ID 或資料（請確認「名字#標籤」與伺服器）'
        : res.status === 429
          ? '請求太頻繁，請稍等 1～2 分鐘再試'
          : `Riot API 錯誤（HTTP ${res.status}）`;
  throw new RiotError(msg, res.status);
}

export function parseRiotId(s: string): { gameName: string; tagLine: string } | null {
  const m = s.trim().match(/^(.+?)\s*#\s*([^#\s]{2,5})$/);
  return m ? { gameName: m[1], tagLine: m[2] } : null;
}

export interface RiotParticipant {
  puuid: string;
  placement: number;
  level: number;
  gold_left: number;
  last_round: number;
  units: { character_id: string; tier: number; itemNames?: string[] }[];
  traits: { name: string; num_units: number; tier_current: number }[];
}
export interface RiotMatch {
  metadata: { match_id: string };
  info: { game_datetime: number; game_version: string; queue_id?: number; tft_set_number?: number; participants: RiotParticipant[] };
}

/** 抓最近 count 場：回傳 { puuid, matches } */
export async function fetchRecentMatches(opts: {
  key: string;
  riotId: string;
  platform: string;
  count?: number;
  skipIds?: Set<string>;
  onProgress?: (done: number, total: number) => void;
}): Promise<{ puuid: string; matches: RiotMatch[] }> {
  const id = parseRiotId(opts.riotId);
  if (!id) throw new RiotError('Riot ID 格式應為「名字#標籤」', 0);
  const p = PLATFORMS.find((x) => x.id === opts.platform) ?? PLATFORMS[0];
  const acc = await riotGet<{ puuid: string }>(
    `https://${p.account}.api.riotgames.com/riot/account/v1/accounts/by-riot-id/${encodeURIComponent(id.gameName)}/${encodeURIComponent(id.tagLine)}`,
    opts.key,
  );
  const ids = await riotGet<string[]>(`https://${p.match}.api.riotgames.com/tft/match/v1/matches/by-puuid/${acc.puuid}/ids?count=${opts.count ?? 20}`, opts.key);
  const todo = ids.filter((m) => !opts.skipIds?.has(m));
  const matches: RiotMatch[] = [];
  for (let i = 0; i < todo.length; i++) {
    try {
      matches.push(await riotGet<RiotMatch>(`https://${p.match}.api.riotgames.com/tft/match/v1/matches/${todo[i]}`, opts.key));
    } catch (e) {
      if ((e as RiotError).status === 429) {
        await new Promise((r) => setTimeout(r, 12000));
        i--;
        continue;
      }
      throw e;
    }
    opts.onProgress?.(i + 1, todo.length);
    await new Promise((r) => setTimeout(r, 120)); // 開發 Key：每秒 20 次
  }
  return { puuid: acc.puuid, matches };
}

// ───────────────────────── 轉成戰績紀錄 ─────────────────────────
const normChamp = (s: string) =>
  s
    .toLowerCase()
    .replace(/^tft\d+_/, '')
    .replace(/^da_(19_)?/, '')
    .replace(/19$/, '')
    .replace(/[^a-z0-9]/g, '');
const normItem = (s: string) =>
  s
    .toLowerCase()
    .replace(/^tft\d*_item_/, '')
    .replace(/^da_/, '')
    .replace(/[^a-z0-9]/g, '');

export const QUEUE_NAME: Record<number, string> = { 1100: '積分', 1090: '一般', 1160: '雙人', 1130: '狂暴' };

/** last_round → 「階段-回合」（第 1 階段 4 回合，之後每階段 7 回合） */
export function stageOf(lastRound: number): string {
  if (lastRound <= 4) return `1-${Math.max(1, lastRound)}`;
  const n = lastRound - 5;
  return `${2 + Math.floor(n / 7)}-${(n % 7) + 1}`;
}

export function toMatchRecord(
  m: RiotMatch,
  puuid: string,
  ctx: { champions: readonly Champion[]; items: readonly Item[]; comps: readonly Comp[]; traits?: readonly { id: string; name: string }[] },
): MatchRecord | null {
  const me = m.info.participants.find((p) => p.puuid === puuid);
  if (!me) return null;
  const champById = new Map(ctx.champions.map((c) => [c.id, c]));
  const itemById = new Map(ctx.items.map((i) => [i.id, i]));
  const champByNorm = new Map(ctx.champions.map((c) => [normChamp(c.id), c]));
  const itemByNorm = new Map(ctx.items.map((i) => [normItem(i.id), i]));
  const taken = new Set<string>();
  const board: BoardUnit[] = [];
  let missed = 0;
  for (const u of me.units) {
    const c = champById.get(u.character_id) ?? champByNorm.get(normChamp(u.character_id));
    if (!c) {
      missed++;
      continue;
    }
    // API 沒有站位：近戰放前排、遠程放後排
    const rows = c.range > 1 ? [3, 2, 1, 0] : [0, 1, 2, 3];
    let cell = { row: 0, col: 0 };
    outer: for (const r of rows)
      for (const col of [3, 2, 4, 1, 5, 0, 6])
        if (!taken.has(`${r},${col}`)) {
          cell = { row: r, col };
          break outer;
        }
    taken.add(`${cell.row},${cell.col}`);
    const items = (u.itemNames ?? []).map((n) => (itemById.get(n) ?? itemByNorm.get(normItem(n)))?.id).filter((x): x is string => Boolean(x)).slice(0, 3);
    board.push({ id: c.id, star: Math.min(3, Math.max(1, u.tier || 1)), items, ...cell });
  }
  // 推定玩的是哪套 OP.GG 陣容
  const best = ctx.comps.map((comp) => matchComp(board, comp)).sort((a, b) => b.similarity - a.similarity)[0];
  const topTrait = [...me.traits].filter((t) => t.tier_current > 0).sort((a, b) => b.num_units - a.num_units)[0];
  const queue = QUEUE_NAME[m.info.queue_id ?? 0] ?? '';
  const traitName = (raw: string) => {
    const exact = ctx.traits?.find((t) => t.id === raw);
    if (exact) return exact.name;
    const k = raw.toLowerCase().replace(/^tft\d+_/, '').replace(/[^a-z0-9]/g, '');
    return ctx.traits?.find((t) => t.id.toLowerCase().replace(/^da_/, '').replace(/19$/, '').replace(/[^a-z0-9]/g, '') === k)?.name ?? raw.replace(/^TFT\d+_/, '');
  };
  return {
    id: `riot:${m.metadata.match_id}`,
    date: new Date(m.info.game_datetime).toISOString(),
    placement: me.placement,
    compId: best && best.similarity >= 0.45 ? best.comp.id : null,
    compName: best && best.similarity >= 0.45 ? best.comp.name : topTrait ? `自組（${topTrait.num_units} ${traitName(topTrait.name)}）` : '自組陣容',
    tier: best && best.similarity >= 0.45 ? best.comp.tier : null,
    board,
    level: me.level,
    gold: me.gold_left,
    components: [],
    notes: [queue && `${queue}`, `結束於 ${stageOf(me.last_round)}`, missed ? `${missed} 隻英雄無法對應` : ''].filter(Boolean).join(' · '),
    patch: [m.info.game_version.match(/\d+\.\d+/)?.[0], m.info.tft_set_number ? `Set ${m.info.tft_set_number}` : ''].filter(Boolean).join(' · '),
  };
}
