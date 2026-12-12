#!/usr/bin/env node
/**
 * TFT 資料同步腳本
 * 主要來源 OP.GG（與遊戲當前賽季同步）：
 *   英雄 / 裝備 / 陣容（Tier、平均名次、主C主坦、三神裝、站位）→ src/data/*.json，圖片 → public/assets/**
 * 備援：OP.GG 解析失敗時輸出 scripts/opgg_debug.json，改用 CommunityDragon 英雄裝備 + 3 套預設陣容。
 *
 * 用法：npm run sync            （已存在的圖片會略過）
 *       npm run sync -- --force  （強制重新下載所有圖片）
 *       CDRAGON_JSON=./local.json OPGG_HTML=./page.html npm run sync  （離線測試用）
 */
import fs from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { OPGG_BASE, cleanText, jsonAfter, normOpggTier, objectsWithKey, parseAbilityDamage, parseItemStats, positionsFromDetail, stagesFromDetail, resolvePayloadRefs, rscText, ROLE_MAP, cellToRowCol } from './opgg.mjs';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(__dirname, '..');
const DATA_DIR = path.join(ROOT, 'src', 'data');
const CHAMP_IMG_DIR = path.join(ROOT, 'public', 'assets', 'champions');
const ITEM_IMG_DIR = path.join(ROOT, 'public', 'assets', 'items');

const CDRAGON_JSON_URL = 'https://raw.communitydragon.org/latest/cdragon/tft/zh_tw.json';
const CDRAGON_GAME_BASE = 'https://raw.communitydragon.org/latest/game/';
const OPGG_URL = 'https://op.gg/zh-tw/tft/meta-trends/comps';

const FORCE = process.argv.includes('--force');
const UA =
  'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36';

/** 9 種基礎散件（固定順序 = 9 宮格順序） */
const BASE_COMPONENTS = [
  'TFT_Item_BFSword',
  'TFT_Item_RecurveBow',
  'TFT_Item_NeedlesslyLargeRod',
  'TFT_Item_TearOfTheGoddess',
  'TFT_Item_ChainVest',
  'TFT_Item_NegatronCloak',
  'TFT_Item_GiantsBelt',
  'TFT_Item_SparringGloves',
  'TFT_Item_Spatula',
];
const COMPONENT_SET = new Set(BASE_COMPONENTS);
const TANK_COMPONENTS = new Set(['TFT_Item_ChainVest', 'TFT_Item_NegatronCloak', 'TFT_Item_GiantsBelt']);

// ───────────────────────────── helpers ─────────────────────────────
const log = (...a) => console.log('[sync]', ...a);
const warn = (...a) => console.warn('[sync] ⚠', ...a);

async function fetchWithRetry(url, { as = 'json', tries = 3, headers = {} } = {}) {
  let lastErr;
  for (let i = 0; i < tries; i++) {
    try {
      const res = await fetch(url, { headers: { 'User-Agent': UA, ...headers } });
      if (!res.ok) throw new Error(`HTTP ${res.status} ${url}`);
      if (as === 'json') return await res.json();
      if (as === 'text') return await res.text();
      return Buffer.from(await res.arrayBuffer());
    } catch (e) {
      lastErr = e;
      if (String(e.message).includes('HTTP 404')) break;
      await new Promise((r) => setTimeout(r, 600 * (i + 1)));
    }
  }
  throw lastErr;
}

async function exists(p) {
  try {
    await fs.access(p);
    return true;
  } catch {
    return false;
  }
}

async function writeJson(file, data) {
  await fs.mkdir(path.dirname(file), { recursive: true });
  await fs.writeFile(file, JSON.stringify(data, null, 2) + '\n', 'utf8');
}

/** ASSETS/Characters/.../x.TFT_Set15.tex → https://raw.communitydragon.org/latest/game/assets/.../x.tft_set15.png */
export function cdragonAssetUrl(iconPath) {
  if (!iconPath) return null;
  const p = iconPath
    .replace(/^\/+/, '')
    .toLowerCase()
    .replace(/\.(tex|dds)$/i, '.png');
  return CDRAGON_GAME_BASE + p;
}

async function pool(items, limit, worker) {
  const results = new Array(items.length);
  let idx = 0;
  const runners = Array.from({ length: Math.min(limit, items.length) }, async () => {
    while (idx < items.length) {
      const i = idx++;
      results[i] = await worker(items[i], i);
    }
  });
  await Promise.all(runners);
  return results;
}

/** 下載圖片；candidates 依序嘗試，回傳是否成功 */
async function downloadImage(candidates, dest) {
  if (!FORCE && (await exists(dest))) return 'cached';
  for (const c of candidates) {
    const url = cdragonAssetUrl(c);
    if (!url) continue;
    try {
      const buf = await fetchWithRetry(url, { as: 'buffer' });
      await fs.writeFile(dest, buf);
      return 'downloaded';
    } catch {
      /* try next */
    }
  }
  return 'failed';
}

async function downloadUrl(url, dest) {
  if (!FORCE && (await exists(dest))) return 'cached';
  try {
    const buf = await fetchWithRetry(url, { as: 'buffer' });
    await fs.writeFile(dest, buf);
    return 'downloaded';
  } catch {
    return 'failed';
  }
}

const safeFile = (id) => id.replace(/[^A-Za-z0-9_\-]/g, '_');

/** 把 CDragon 描述中的 @Var@、<tag>、%i:xxx% 清掉，盡量代入 effects 數值 */
export function cleanDesc(desc = '', effects = {}) {
  const lowerEffects = Object.fromEntries(Object.entries(effects || {}).map(([k, v]) => [k.toLowerCase(), v]));
  const fmt = (n) => (Number.isInteger(n) ? String(n) : String(Math.round(n * 10) / 10));
  return String(desc)
    .replace(/<br\s*\/?>/gi, '\n')
    .replace(/@([A-Za-z0-9_.{}]+?)(\*100)?@/g, (_, key, mul) => {
      const v = lowerEffects[String(key).toLowerCase()];
      if (typeof v !== 'number') return '';
      return fmt(mul ? v * 100 : v);
    })
    .replace(/%i:[A-Za-z0-9_]+%/g, '')
    .replace(/<[^>]+>/g, '')
    .replace(/\(\s*\)/g, '')
    .replace(/[ \t]+/g, ' ')
    .replace(/\n\s*\n+/g, '\n')
    .trim();
}

// ───────────────────────────── CommunityDragon ─────────────────────────────
function pickLatestSet(cd) {
  const list = Array.isArray(cd.setData) ? cd.setData : Object.values(cd.sets || {});
  const isMain = (s) => /^TFTSet\d+$/i.test(s.mutator || '');
  const candidates = list.filter((s) => (s.champions || []).length > 0);
  const mains = candidates.filter(isMain);
  const pool_ = mains.length ? mains : candidates;
  pool_.sort((a, b) => (Number(b.number) || 0) - (Number(a.number) || 0));
  return pool_[0];
}

function guessRole(c) {
  const s = c.stats || {};
  const range = Number(s.range ?? 1);
  if (range <= 1 && (Number(s.armor) >= 40 || Number(s.hp) >= 650)) return 'tank';
  if (range <= 1) return 'fighter';
  return 'carry';
}

export async function syncCommunityDragon() {
  log('下載 CommunityDragon zh_tw.json …');
  const cd = process.env.CDRAGON_JSON
    ? JSON.parse(await fs.readFile(process.env.CDRAGON_JSON, 'utf8'))
    : await fetchWithRetry(CDRAGON_JSON_URL);

  const set = pickLatestSet(cd);
  if (!set) throw new Error('找不到任何賽季資料 (setData)');
  log(`最新賽季：Set ${set.number} (${set.mutator}) ${set.name ?? ''}`);

  // ---- 英雄 ----
  const champions = (set.champions || [])
    .filter((c) => c.apiName && c.name && (c.traits || []).length > 0 && c.cost >= 1 && c.cost <= 7)
    .map((c) => ({
      id: c.apiName,
      name: c.name,
      cost: c.cost,
      traits: c.traits,
      role: guessRole(c),
      range: Number(c.stats?.range ?? 1),
      icon: `/assets/champions/${safeFile(c.apiName)}.png`,
      _src: [c.squareIcon, c.tileIcon, c.icon].filter(Boolean),
    }))
    .sort((a, b) => a.cost - b.cost || a.name.localeCompare(b.name, 'zh-Hant'));

  // ---- 裝備 ----
  const rawItems = Array.isArray(cd.items) ? cd.items : [];
  const setItemIds = new Set(set.items || []);
  const byApi = new Map(rawItems.map((it) => [it.apiName, it]));

  const components = BASE_COMPONENTS.map((id) => byApi.get(id)).filter(Boolean);
  if (components.length < 9) warn(`基礎散件只找到 ${components.length} 個`);

  // 可合成成裝：composition 剛好 2 個基礎散件；同組合有多個版本時優先採用本賽季清單中的
  const byPair = new Map();
  for (const it of rawItems) {
    const comp = it.composition || [];
    if (comp.length !== 2 || !comp.every((x) => COMPONENT_SET.has(x))) continue;
    if (!it.name || !it.icon) continue;
    const key = [...comp].sort().join('+');
    const inSet = setItemIds.has(it.apiName);
    const prev = byPair.get(key);
    const score = (inSet ? 100 : 0) + (/^TFT_Item_/.test(it.apiName) ? 10 : 0) + (/Emblem/i.test(it.apiName) ? 0 : 1);
    // 金鏟鏟組合（紋章）必須在本賽季清單內，避免抓到舊賽季紋章
    if (comp.includes('TFT_Item_Spatula') && setItemIds.size && !inSet) continue;
    if (!prev || score > prev.score) byPair.set(key, { it, score });
  }

  const toItem = (it, isComponent) => ({
    id: it.apiName,
    name: it.name,
    desc: cleanDesc(it.desc, it.effects),
    icon: `/assets/items/${safeFile(it.apiName)}.png`,
    composition: isComponent ? [] : [...it.composition],
    isComponent,
    isEmblem: /Emblem/i.test(it.apiName) || (it.composition || []).includes('TFT_Item_Spatula'),
    _src: [it.icon],
  });

  const items = [
    ...components.map((it) => toItem(it, true)),
    ...[...byPair.values()].map(({ it }) => toItem(it, false)),
  ];

  // ---- 圖片 ----
  await fs.mkdir(CHAMP_IMG_DIR, { recursive: true });
  await fs.mkdir(ITEM_IMG_DIR, { recursive: true });
  const stat = { downloaded: 0, cached: 0, failed: 0 };
  const failed = [];
  await pool([...champions, ...items], 8, async (entry) => {
    const dir = entry.icon.startsWith('/assets/champions/') ? CHAMP_IMG_DIR : ITEM_IMG_DIR;
    const dest = path.join(dir, path.basename(entry.icon));
    const r = await downloadImage(entry._src, dest);
    stat[r]++;
    if (r === 'failed') failed.push(entry.id);
  });
  log(`圖片：新下載 ${stat.downloaded}、已存在 ${stat.cached}、失敗 ${stat.failed}`);
  if (failed.length) warn('下載失敗：', failed.slice(0, 20).join(', '));

  const strip = ({ _src, ...rest }) => rest;
  const now = new Date().toISOString();
  const championsOut = {
    set: { number: set.number, name: set.name ?? '', mutator: set.mutator ?? '' },
    updatedAt: now,
    champions: champions.map(strip),
  };
  const itemsOut = {
    updatedAt: now,
    components: BASE_COMPONENTS.filter((id) => byApi.has(id)),
    items: items.map(strip),
  };
  await writeJson(path.join(DATA_DIR, 'champions.json'), championsOut);
  await writeJson(path.join(DATA_DIR, 'items.json'), itemsOut);
  log(`✔ 英雄 ${championsOut.champions.length} 名、成裝 ${itemsOut.items.length - components.length} 件`);
  return { champions: championsOut.champions, items: itemsOut.items };
}

// ───────────────────────────── OP.GG ─────────────────────────────
function buildLookup(champions, items) {
  const norm = (s) => String(s ?? '').toLowerCase().replace(/[\s'._\-]/g, '');
  const champMap = new Map();
  for (const c of champions) {
    const short = c.id.replace(/^tft\d+_/i, '');
    for (const k of [c.id, short, c.name]) champMap.set(norm(k), c.id);
  }
  const itemMap = new Map();
  for (const it of items) {
    const short = it.id.replace(/^tft\d*_item_/i, '');
    for (const k of [it.id, short, it.name]) itemMap.set(norm(k), it.id);
  }
  const resolve = (map, raw) => {
    if (raw == null) return null;
    if (typeof raw === 'object') {
      raw = raw.apiName ?? raw.api_name ?? raw.key ?? raw.id ?? raw.name ?? raw.character_id ?? raw.item_id;
    }
    const k = norm(raw);
    if (map.has(k)) return map.get(k);
    const stripped = k.replace(/^tft\d*(item)?/, '');
    if (map.has(stripped)) return map.get(stripped);
    for (const [key, val] of map) if (key.endsWith(stripped) && stripped.length > 3) return val;
    return null;
  };
  return {
    champ: (raw) => resolve(champMap, raw),
    item: (raw) => resolve(itemMap, raw),
  };
}

const UNIT_KEYS = ['units', 'champions', 'members', 'composition', 'unitList', 'unit_list', 'champion_list', 'board'];
const unitArrayOf = (o) => {
  for (const k of UNIT_KEYS) if (Array.isArray(o?.[k]) && o[k].length >= 3) return o[k];
  return null;
};

/** 在 pageProps 中深度搜尋「看起來像陣容列表」的陣列 */
function findCompArrays(root) {
  const found = [];
  const seen = new Set();
  const walk = (node, depth) => {
    if (!node || typeof node !== 'object' || depth > 12 || seen.has(node)) return;
    seen.add(node);
    if (Array.isArray(node)) {
      const objs = node.filter((x) => x && typeof x === 'object' && !Array.isArray(x));
      const hits = objs.filter((x) => unitArrayOf(x));
      if (hits.length >= 3 && hits.length >= objs.length * 0.6) found.push(node);
      node.forEach((x) => walk(x, depth + 1));
    } else {
      Object.values(node).forEach((x) => walk(x, depth + 1));
    }
  };
  walk(root, 0);
  return found.sort((a, b) => b.length - a.length);
}

const pick = (o, keys) => {
  for (const k of keys) if (o?.[k] != null && o[k] !== '') return o[k];
  return undefined;
};

function normTier(t, idx) {
  if (t == null) return ['S', 'S', 'A', 'A', 'A', 'B'][idx] ?? 'B';
  if (typeof t === 'number') return ['S', 'S', 'A', 'B', 'C', 'D'][t] ?? 'C';
  const s = String(t).toUpperCase().replace(/TIER|[^A-Z]/g, '');
  return ['S', 'A', 'B', 'C', 'D'].includes(s[0]) ? s[0] : 'B';
}

function parsePosition(u) {
  const p = pick(u, ['position', 'pos', 'coordinate', 'coord', 'hex', 'cell', 'location']);
  if (p && typeof p === 'object') {
    const row = pick(p, ['row', 'y', 'r']);
    const col = pick(p, ['col', 'column', 'x', 'c']);
    if (row != null && col != null) return { row: Number(row), col: Number(col) };
  }
  const row = pick(u, ['row', 'y']);
  const col = pick(u, ['col', 'column', 'x']);
  if (row != null && col != null) return { row: Number(row), col: Number(col) };
  const idx = typeof p === 'number' ? p : pick(u, ['hexIndex', 'hex_index', 'cellIndex', 'index_on_board']);
  if (typeof idx === 'number' && idx >= 0 && idx < 28) return { row: Math.floor(idx / 7), col: idx % 7 };
  return null;
}

function normalizePositions(units) {
  const withPos = units.filter((u) => u.row != null);
  if (withPos.length) {
    const maxRow = Math.max(...withPos.map((u) => u.row));
    const minRow = Math.min(...withPos.map((u) => u.row));
    // 1-based → 0-based
    if (minRow >= 1 && maxRow === 4) withPos.forEach((u) => (u.row -= 1));
    const maxCol = Math.max(...withPos.map((u) => u.col));
    const minCol = Math.min(...withPos.map((u) => u.col));
    if (minCol >= 1 && maxCol === 7) withPos.forEach((u) => (u.col -= 1));
  }
  autoPlace(units);
}

/** 沒有座標的英雄自動擺位：坦克前排(row 0)、主C與遠程後排(row 3) */
export function autoPlace(units, champById = null) {
  const taken = new Set(units.filter((u) => u.row != null && u.row >= 0 && u.row < 4 && u.col >= 0 && u.col < 7).map((u) => `${u.row},${u.col}`));
  const order = {
    0: [3, 2, 4, 1, 5, 0, 6],
    1: [3, 2, 4, 1, 5, 0, 6],
    2: [0, 6, 1, 5, 2, 4, 3],
    3: [0, 6, 1, 5, 2, 4, 3],
  };
  const place = (u, rows) => {
    for (const r of rows)
      for (const c of order[r])
        if (!taken.has(`${r},${c}`)) {
          taken.add(`${r},${c}`);
          u.row = r;
          u.col = c;
          return;
        }
  };
  for (const u of units) {
    if (u.row != null && u.row >= 0 && u.row < 4 && u.col >= 0 && u.col < 7) continue;
    const champ = champById?.get(u.id);
    const ranged = champ ? champ.range > 1 : false;
    if (u.role === 'tank') place(u, [0, 1, 2, 3]);
    else if (u.role === 'carry' || ranged) place(u, [3, 2, 1, 0]);
    else place(u, [1, 0, 2, 3]);
  }
}

/** 依裝備推定主C / 主坦 */
export function assignRoles(units, itemsById, champById) {
  units.forEach((u) => (u.role = u.role ?? null));
  const withItems = units.filter((u) => u.items.length);
  const tankScore = (u) =>
    u.items.reduce((s, id) => s + (itemsById.get(id)?.composition || []).filter((c) => TANK_COMPONENTS.has(c)).length, 0);
  const cost = (u) => champById.get(u.id)?.cost ?? 0;
  let carry = units.find((u) => u.role === 'carry');
  if (!carry) {
    carry = [...withItems].sort((a, b) => b.items.length - a.items.length || tankScore(a) - tankScore(b) || cost(b) - cost(a))[0];
    if (carry) carry.role = 'carry';
  }
  if (!units.some((u) => u.role === 'tank')) {
    const tank = [...withItems].filter((u) => u !== carry && tankScore(u) > 0).sort((a, b) => tankScore(b) - tankScore(a))[0];
    if (tank) tank.role = 'tank';
  }
  return units;
}

function compName(raw, units, champById, idx) {
  const n = pick(raw, ['name', 'title', 'comp_name', 'compName', 'display_name', 'displayName']);
  if (typeof n === 'string' && n.trim()) return n.trim();
  const carry = units.find((u) => u.role === 'carry');
  const cname = carry ? champById.get(carry.id)?.name : null;
  return cname ? `${cname} 主C 陣容` : `強勢陣容 #${idx + 1}`;
}

export function parseOpggPageProps(pageProps, champions, items) {
  const lookup = buildLookup(champions, items);
  const champById = new Map(champions.map((c) => [c.id, c]));
  const itemsById = new Map(items.map((i) => [i.id, i]));
  const arrays = findCompArrays(pageProps);
  for (const arr of arrays) {
    const comps = [];
    arr.forEach((raw, idx) => {
      const rawUnits = unitArrayOf(raw);
      if (!rawUnits) return;
      const units = [];
      for (const u of rawUnits) {
        const id = lookup.champ(typeof u === 'object' ? pick(u, ['apiName', 'api_name', 'character_id', 'characterId', 'champion_id', 'championId', 'unit_id', 'unitId', 'key', 'id', 'name', 'champion', 'unit']) : u);
        if (!id || units.some((x) => x.id === id)) continue;
        const rawItems = typeof u === 'object' ? pick(u, ['items', 'item_ids', 'itemIds', 'item_list', 'recommended_items', 'core_items']) : null;
        const itemIds = (Array.isArray(rawItems) ? rawItems : [])
          .map((x) => lookup.item(x))
          .filter((x) => x && !itemsById.get(x)?.isComponent)
          .slice(0, 3);
        const pos = typeof u === 'object' ? parsePosition(u) : null;
        const star = typeof u === 'object' ? Number(pick(u, ['star', 'tier', 'stars', 'level'])) : NaN;
        const roleRaw = typeof u === 'object' ? String(pick(u, ['role', 'type']) ?? '').toLowerCase() : '';
        units.push({
          id,
          items: itemIds,
          row: pos?.row ?? null,
          col: pos?.col ?? null,
          star: star >= 1 && star <= 3 ? star : null,
          role: /carry|main|core/.test(roleRaw) ? 'carry' : /tank/.test(roleRaw) ? 'tank' : null,
        });
      }
      if (units.length < 4) return;
      assignRoles(units, itemsById, champById);
      normalizePositions(units);
      autoPlace(units, champById);
      const avg = Number(pick(raw, ['avg_placement', 'avgPlacement', 'average_placement', 'averagePlacement', 'avg_rank', 'avgRank', 'placement', 'avg']));
      const top4 = Number(pick(raw, ['top4_rate', 'top4Rate', 'top_4_rate', 'top4']));
      const win = Number(pick(raw, ['win_rate', 'winRate', 'first_rate', 'top1_rate', 'top1Rate']));
      comps.push({
        id: String(pick(raw, ['id', 'comp_id', 'compId', 'key', 'slug']) ?? `opgg-${idx + 1}`),
        name: compName(raw, units, champById, idx),
        tier: normTier(pick(raw, ['tier', 'rank_tier', 'rankTier', 'grade', 'tierLabel']), idx),
        avgPlacement: Number.isFinite(avg) ? Math.round(avg * 100) / 100 : null,
        top4Rate: Number.isFinite(top4) ? Math.round((top4 > 1 ? top4 / 100 : top4) * 10000) / 10000 : null,
        winRate: Number.isFinite(win) ? Math.round((win > 1 ? win / 100 : win) * 10000) / 10000 : null,
        champions: units.map(({ id, items: its, row, col, star, role }) => ({ id, items: its, row, col, star, role })),
      });
    });
    if (comps.length >= 3) return comps;
  }
  return [];
}

export async function syncOpgg(champions, items) {
  const debugFile = path.join(__dirname, 'opgg_debug.json');
  let pageProps = null;
  let reason = '';
  try {
    log('抓取 OP.GG 陣容 …');
    const html = process.env.OPGG_HTML
      ? await fs.readFile(process.env.OPGG_HTML, 'utf8')
      : await fetchWithRetry(OPGG_URL, {
          as: 'text',
          headers: { 'Accept-Language': 'zh-TW,zh;q=0.9', Accept: 'text/html,application/xhtml+xml' },
        });
    const m = html.match(/<script[^>]*id=["']__NEXT_DATA__["'][^>]*>([\s\S]*?)<\/script>/i);
    if (!m) {
      reason = '頁面中找不到 <script id="__NEXT_DATA__">（可能已改為 App Router / 被擋）';
      await writeJson(debugFile, { reason, fetchedAt: new Date().toISOString(), htmlHead: html.slice(0, 4000) });
    } else {
      const nextData = JSON.parse(m[1]);
      pageProps = nextData?.props?.pageProps ?? nextData?.props ?? nextData;
      const comps = parseOpggPageProps(pageProps, champions, items);
      if (comps.length) {
        log(`✔ OP.GG 解析出 ${comps.length} 套陣容`);
        return { source: 'opgg', comps };
      }
      reason = 'pageProps 中找不到陣容陣列（結構可能已變動）';
      await writeJson(debugFile, pageProps);
    }
  } catch (e) {
    reason = `OP.GG 抓取失敗：${e.message}`;
    await writeJson(debugFile, { reason, fetchedAt: new Date().toISOString() });
  }
  warn(reason);
  warn(`已輸出除錯資料到 scripts/opgg_debug.json，改用 3 套預設陣容`);
  return { source: 'mock', reason, comps: buildMockComps(champions, items) };
}

// ───────────────────────────── 預設假資料 ─────────────────────────────
const RECIPES = {
  ad: [
    ['TFT_Item_BFSword', 'TFT_Item_SparringGloves'],
    ['TFT_Item_BFSword', 'TFT_Item_BFSword'],
    ['TFT_Item_BFSword', 'TFT_Item_RecurveBow'],
  ],
  ap: [
    ['TFT_Item_NeedlesslyLargeRod', 'TFT_Item_SparringGloves'],
    ['TFT_Item_TearOfTheGoddess', 'TFT_Item_TearOfTheGoddess'],
    ['TFT_Item_NeedlesslyLargeRod', 'TFT_Item_NeedlesslyLargeRod'],
  ],
  as: [
    ['TFT_Item_NeedlesslyLargeRod', 'TFT_Item_RecurveBow'],
    ['TFT_Item_RecurveBow', 'TFT_Item_SparringGloves'],
    ['TFT_Item_BFSword', 'TFT_Item_RecurveBow'],
  ],
  tank: [
    ['TFT_Item_GiantsBelt', 'TFT_Item_GiantsBelt'],
    ['TFT_Item_ChainVest', 'TFT_Item_ChainVest'],
    ['TFT_Item_NegatronCloak', 'TFT_Item_NegatronCloak'],
  ],
  tank2: [
    ['TFT_Item_ChainVest', 'TFT_Item_NegatronCloak'],
    ['TFT_Item_ChainVest', 'TFT_Item_GiantsBelt'],
    ['TFT_Item_NegatronCloak', 'TFT_Item_GiantsBelt'],
  ],
};

export function buildMockComps(champions, items) {
  const pairIndex = new Map(items.filter((i) => i.composition.length === 2).map((i) => [[...i.composition].sort().join('+'), i.id]));
  const recipe = (key) => RECIPES[key].map((p) => pairIndex.get([...p].sort().join('+'))).filter(Boolean);
  const champById = new Map(champions.map((c) => [c.id, c]));

  const traitCount = new Map();
  champions.forEach((c) => c.traits.forEach((t) => traitCount.set(t, (traitCount.get(t) || 0) + 1)));
  const topTraits = [...traitCount.entries()].filter(([, n]) => n >= 4).sort((a, b) => b[1] - a[1]).map(([t]) => t);

  const plans = [
    { tier: 'S', avg: 3.82, carryItems: 'ad', tankItems: 'tank' },
    { tier: 'A', avg: 4.05, carryItems: 'ap', tankItems: 'tank2' },
    { tier: 'A', avg: 4.21, carryItems: 'as', tankItems: 'tank' },
  ];

  const used = new Set();
  const usedCarries = new Set();
  const comps = [];
  for (let i = 0; i < 3; i++) {
    const trait = topTraits[i] ?? topTraits[0];
    let members = champions.filter((c) => trait && c.traits.includes(trait)).sort((a, b) => b.cost - a.cost);
    // 從同羈絆以外補到 8 人（優先與已選英雄有共同羈絆者）
    const pool_ = champions
      .filter((c) => !members.includes(c))
      .map((c) => ({ c, share: c.traits.filter((t) => members.some((m) => m.traits.includes(t))).length }))
      .sort((a, b) => b.share - a.share || b.c.cost - a.c.cost || (used.has(a.c.id) ? 1 : 0) - (used.has(b.c.id) ? 1 : 0));
    members = members.slice(0, 6);
    for (const { c } of pool_) {
      if (members.length >= 8) break;
      members.push(c);
    }
    members.forEach((m) => used.add(m.id));

    const plan = plans[i];
    const carryPool = members.filter((m) => (plan.carryItems === 'ad' || plan.carryItems === 'as' ? m.range > 1 : true));
    const carryCands = (carryPool.length ? carryPool : members).filter((m) => m.role !== 'tank').sort((a, b) => b.cost - a.cost);
    const carry = carryCands.find((m) => !usedCarries.has(m.id)) ?? members.find((m) => !usedCarries.has(m.id)) ?? members[0];
    usedCarries.add(carry.id);
    const tank =
      members.filter((m) => m !== carry && m.range <= 1).sort((a, b) => (b.role === 'tank') - (a.role === 'tank') || b.cost - a.cost)[0] ??
      members.find((m) => m !== carry);
    const units = members.map((m) => ({
      id: m.id,
      items: m === carry ? recipe(plan.carryItems) : m === tank ? recipe(plan.tankItems) : [],
      row: null,
      col: null,
      star: m === carry ? 3 : m.cost <= 2 ? 3 : 2,
      role: m === carry ? 'carry' : m === tank ? 'tank' : m.range <= 1 ? 'tank-ish' : null,
    }));
    autoPlace(units, champById);
    units.forEach((u) => u.role === 'tank-ish' && (u.role = null));
    comps.push({
      id: `mock-${i + 1}`,
      name: `${trait ?? '綜合'} ${champById.get(carry.id)?.name ?? ''}`.trim(),
      tier: plan.tier,
      avgPlacement: plan.avg,
      top4Rate: null,
      winRate: null,
      champions: units,
    });
  }
  return comps;
}


// ───────────────────────────── OP.GG 主流程 ─────────────────────────────
const OPGG_COMPONENTS = [
  'DA_Component_BFSword',
  'DA_Component_RecurveBow',
  'DA_Component_NeedlesslyLargeRod',
  'DA_Component_TearOfTheGoddess',
  'DA_Component_ChainVest',
  'DA_Component_NegatronCloak',
  'DA_Component_GiantsBelt',
  'DA_Component_SparringGloves',
  'DA_Component_Spatula',
  'DA_Component_FryingPan',
];
const OPGG_TANK_COMPONENTS = new Set(['DA_Component_ChainVest', 'DA_Component_NegatronCloak', 'DA_Component_GiantsBelt']);

async function opggPage(url) {
  const html = await fetchWithRetry(url, {
    as: 'text',
    headers: { 'Accept-Language': 'zh-TW,zh;q=0.9', Accept: 'text/html,application/xhtml+xml' },
  });
  return { html, rsc: rscText(html) };
}

const extOf = (url, def) => (url?.match(/\.(png|jpe?g|webp|svg)(?:\?|$)/i)?.[1] ?? def).toLowerCase();

export async function syncFromOpgg() {
  log('抓取 OP.GG 陣容列表 …');
  const list = await opggPage(`${OPGG_BASE}/comps`);
  const rawPayload = jsonAfter(list.rsc, '"payload":');
  const payload = rawPayload ? resolvePayloadRefs(rawPayload, rawPayload) : null;
  const tables = payload?.tables;
  const value = payload?.value;
  if (!tables?.champions?.length || !Array.isArray(value?.comps) || !value.comps.length) {
    const err = new Error('陣容頁 RSC 中找不到 payload.tables / value.comps（OP.GG 結構可能已變動）');
    err.debug = { reason: err.message, fetchedAt: new Date().toISOString(), hasNextData: /__NEXT_DATA__/.test(list.html), rscLength: list.rsc.length, rscHead: list.rsc.slice(0, 20000) };
    throw err;
  }
  const season = value.comps.map((c) => c.teamCode?.match(/TFTSet(\d+)/)?.[1]).find(Boolean) ?? '';
  const patch = list.rsc.match(/"game_version":"([^"]+)"/)?.[1] ?? '';

  // ---- 裝備（完整合成表）----
  log('抓取 OP.GG 裝備表 …');
  let itemObjs = [];
  try {
    const itemPage = await opggPage(`${OPGG_BASE}/item`);
    itemObjs = objectsWithKey(itemPage.rsc, (o) => typeof o.key === 'string' && o.key.startsWith('DA_') && typeof o.name === 'string' && 'compositions' in o);
  } catch (e) {
    warn('裝備頁抓取失敗，改用陣容頁的裝備資料：', e.message);
  }
  const itemByKey = new Map();
  for (const o of itemObjs) if (!itemByKey.has(o.key)) itemByKey.set(o.key, o);
  // 陣容頁 tables.items 也合併進來（含 componentItems）
  for (const it of tables.items || []) {
    if (!itemByKey.has(it.key)) itemByKey.set(it.key, { ...it, compositions: it.components ?? it.compositions ?? [] });
    for (const c of it.componentItems || []) if (!itemByKey.has(c.key)) itemByKey.set(c.key, { ...c, category: 'component', compositions: [] });
  }

  const KEEP = new Set(['core', 'emblem', 'component']);
  const items = [];
  for (const o of itemByKey.values()) {
    const isComponent = o.key.startsWith('DA_Component_') || o.category === 'component';
    const comp = Array.isArray(o.compositions) ? o.compositions : [];
    if (!isComponent && !(KEEP.has(o.category) && comp.length === 2)) continue;
    if (!o.name || /CHANGEME/i.test(o.key)) continue;
    items.push({
      id: o.key,
      name: o.name,
      desc: [cleanText(o.description), cleanText(o.statDescription)].filter(Boolean).join('\n'),
      icon: `/assets/items/${safeFile(o.key)}.${extOf(o.imageUrl, 'png')}`,
      composition: isComponent ? [] : comp,
      isComponent,
      isEmblem: o.category === 'emblem' || /Emblem/i.test(o.key),
      stats: parseItemStats(o.statDescription),
      _url: o.imageUrl,
    });
  }
  const components = OPGG_COMPONENTS.filter((k) => items.some((i) => i.id === k));
  if (components.length < 9) warn(`基礎散件只找到 ${components.length}/9 個`);

  // ---- 英雄 ----
  const traitName = (idx) => tables.traits?.[idx]?.name;
  const champions = [];
  const seenImg = new Set();
  const pushChamp = (c, traits) => {
    if (!c?.key || !c.name || seenImg.has(c.imageUrl)) return;
    seenImg.add(c.imageUrl);
    const st = c.combatStats || {};
    const range = Number(st.range ?? 1);
    champions.push({
      id: c.key,
      name: c.name,
      cost: Number(c.cost) || 1,
      traits,
      role: range > 1 ? 'carry' : Number(st.armor) >= 50 || Number(st.health) >= 800 ? 'tank' : 'fighter',
      range,
      icon: `/assets/champions/${safeFile(c.key)}.${extOf(c.imageUrl, 'jpg')}`,
      stats: c.combatStats
        ? {
            hp: Number(st.health) || 500,
            ad: Number(st.attackDamage) || 40,
            as: Number(st.attackSpeed) || 0.7,
            armor: Number(st.armor) || 20,
            mr: Number(st.magicResistance) || 20,
            mana: Number(st.mana) || 0,
            initialMana: Number(st.initialMana) || 0,
            crit: Number(st.critChance) || 0.25,
            critMult: Number(st.critMultiplier) || 1.4,
          }
        : null,
      ability: c.ability
        ? { name: c.ability.name ?? '', desc: cleanText(c.ability.description), damage: parseAbilityDamage(c.ability.description) }
        : null,
      unlock: Array.isArray(c.unlock) && c.unlock.length ? c.unlock.map(String) : null,
      _url: c.imageUrl,
    });
  };
  for (const c of tables.champions) pushChamp(c, (c.traits || []).map((t) => traitName(t.trait ?? t)).filter(Boolean));
  for (const c of value.champions || []) pushChamp(c, []);
  champions.sort((a, b) => a.cost - b.cost || a.name.localeCompare(b.name, 'zh-Hant'));
  const champById = new Map(champions.map((c) => [c.id, c]));
  const itemsById = new Map(items.map((i) => [i.id, i]));

  // ---- 陣容 ----
  const comps = value.comps.map((c) => {
    const units = (c.units || [])
      .map((u) => {
        const key = tables.champions[u.champion]?.key;
        if (!key) return null;
        const rc = cellToRowCol(u.cell);
        return {
          id: key,
          items: (u.items || []).map((i) => tables.items?.[i]?.key).filter((k) => k && itemsById.has(k)).slice(0, 3),
          row: rc?.row ?? null,
          col: rc?.col ?? null,
          star: Number(u.star) || null,
          role: ROLE_MAP[u.role] ?? null,
        };
      })
      .filter(Boolean);
    const st = c.stats || {};
    return {
      id: String(c.id),
      name: c.name,
      tier: normOpggTier(c.integratedTier?.tier ?? st.tier),
      avgPlacement: st.avgPlacement != null ? Math.round(st.avgPlacement * 100) / 100 : null,
      top4Rate: st.top4Rate ?? null,
      winRate: st.winRate ?? null,
      level: c.level ?? null,
      isReroll: Boolean(c.isReroll),
      champions: units,
    };
  }).filter((c) => c.champions.length >= 3);

  // ---- 站位（從陣容詳細頁的前/中期棋盤）----
  log(`抓取 ${comps.length} 套陣容的站位 …`);
  let posHit = 0;
  await pool(comps, 4, async (comp) => {
    try {
      const { rsc } = await opggPage(`${OPGG_BASE}/comps/${comp.id}`);
      const pos = positionsFromDetail(rsc);
      const known = new Set(champById.keys());
      const stages = stagesFromDetail(rsc)
        .map((st) => ({ ...st, units: st.units.filter((u) => known.has(u.id)) }))
        .filter((st) => st.units.length);
      if (stages.length) comp.stages = stages;
      const taken = new Set();
      // 先放主C / 主坦，再放其他
      const order = [...comp.champions].sort((a, b) => (a.role ? 0 : 1) - (b.role ? 0 : 1));
      for (const u of order) {
        const rc = pos.get(u.id);
        if (rc && !taken.has(`${rc.row},${rc.col}`)) {
          u.row = rc.row;
          u.col = rc.col;
          taken.add(`${rc.row},${rc.col}`);
          posHit++;
        }
      }
    } catch (e) {
      warn(`站位抓取失敗 ${comp.name}: ${e.message}`);
    }
    // 主坦裝備判定（OP.GG 沒標 tank 時）
    if (!comp.champions.some((u) => u.role === 'tank')) {
      const tank = comp.champions
        .filter((u) => u.role !== 'carry' && u.items.length)
        .map((u) => ({ u, s: u.items.reduce((n, id) => n + (itemsById.get(id)?.composition || []).filter((x) => OPGG_TANK_COMPONENTS.has(x)).length, 0) }))
        .sort((a, b) => b.s - a.s)[0];
      if (tank?.s) tank.u.role = 'tank';
    }
    autoPlace(comp.champions, champById);
  });
  log(`站位：${posHit} 個英雄取得 OP.GG 座標，其餘自動擺位`);

  // ---- 圖片 ----
  await fs.mkdir(CHAMP_IMG_DIR, { recursive: true });
  await fs.mkdir(ITEM_IMG_DIR, { recursive: true });
  const stat = { downloaded: 0, cached: 0, failed: 0 };
  const failed = [];
  await pool([...champions, ...items], 8, async (e) => {
    const dir = e.icon.startsWith('/assets/champions/') ? CHAMP_IMG_DIR : ITEM_IMG_DIR;
    const r = e._url ? await downloadUrl(e._url, path.join(dir, path.basename(e.icon))) : 'failed';
    stat[r]++;
    if (r === 'failed') failed.push(e.id);
  });
  log(`圖片：新下載 ${stat.downloaded}、已存在 ${stat.cached}、失敗 ${stat.failed}`);
  if (failed.length) warn('下載失敗：', failed.slice(0, 20).join(', '));

  // ---- 羈絆 ----
  const traits = (tables.traits || [])
    .filter((t) => t?.key && t.name)
    .map((t) => ({
      id: t.key,
      name: t.name,
      desc: cleanText(t.description),
      icon: `/assets/traits/${safeFile(t.key)}.${extOf(t.imageUrl, 'svg')}`,
      levels: (Array.isArray(t.levels) ? t.levels : [])
        .filter((l) => l && Number(l.count) > 0)
        .map((l) => ({ count: Number(l.count), style: Number(l.style) || 0, desc: cleanText(l.description) })),
      _url: t.imageUrl,
    }));
  const TRAIT_IMG_DIR = path.join(ROOT, 'public', 'assets', 'traits');
  await fs.mkdir(TRAIT_IMG_DIR, { recursive: true });
  await pool(traits, 8, async (t) => {
    if (t._url) await downloadUrl(t._url, path.join(TRAIT_IMG_DIR, path.basename(t.icon)));
  });

  const strip = ({ _url, ...rest }) => rest;
  const now = new Date().toISOString();
  return {
    traits: { updatedAt: now, traits: traits.map(strip) },
    champions: { set: { number: season, name: patch ? `版本 ${patch}` : '', mutator: `TFTSet${season}` }, updatedAt: now, champions: champions.map(strip) },
    items: { updatedAt: now, components, items: items.map(strip) },
    comps: { updatedAt: now, source: 'opgg', patch, comps },
  };
}

// ───────────────────────────── main ─────────────────────────────
async function main() {
  const t0 = Date.now();
  const debugFile = path.join(__dirname, 'opgg_debug.json');
  try {
    const out = await syncFromOpgg();
    await writeJson(path.join(DATA_DIR, 'champions.json'), out.champions);
    await writeJson(path.join(DATA_DIR, 'items.json'), out.items);
    await writeJson(path.join(DATA_DIR, 'comps.json'), out.comps);
    await writeJson(path.join(DATA_DIR, 'traits.json'), out.traits);
    log(`✔ OP.GG：Set ${out.champions.set.number}（${out.comps.patch}）英雄 ${out.champions.champions.length}、裝備 ${out.items.items.length}、陣容 ${out.comps.comps.length}`);
    log(`完成，耗時 ${((Date.now() - t0) / 1000).toFixed(1)}s`);
    return;
  } catch (e) {
    warn(`OP.GG 同步失敗：${e.message}`);
    await writeJson(debugFile, e.debug ?? { reason: e.message, stack: e.stack, fetchedAt: new Date().toISOString() });
    warn('已輸出除錯資料到 scripts/opgg_debug.json，改用 CommunityDragon + 預設陣容');
  }

  let data;
  try {
    data = await syncCommunityDragon();
  } catch (e) {
    console.error('[sync] ✖ CommunityDragon 同步也失敗：', e.message);
    console.error('[sync]   既有的 src/data/*.json 未被修改。');
    process.exit(1);
  }
  const comps = buildMockComps(data.champions, data.items);
  await writeJson(path.join(DATA_DIR, 'comps.json'), {
    updatedAt: new Date().toISOString(),
    source: 'mock',
    note: 'OP.GG 解析失敗，使用預設陣容',
    comps,
  });
  log(`✔ comps.json：${comps.length} 套（來源：mock）`);
  log(`完成，耗時 ${((Date.now() - t0) / 1000).toFixed(1)}s`);
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  main();
}
