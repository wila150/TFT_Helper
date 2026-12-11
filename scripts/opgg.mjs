/**
 * OP.GG（App Router / RSC 版）資料解析
 * - 陣容列表：https://op.gg/zh-tw/tft/meta-trends/comps   → payload { tables:{champions,items,traits}, value:{comps,...} }
 * - 裝備列表：https://op.gg/zh-tw/tft/meta-trends/item    → { key, name, imageUrl, category, compositions:[a,b], description, statDescription }
 * - 陣容詳細：https://op.gg/zh-tw/tft/meta-trends/comps/<id> → 各階段棋盤 cell {x:1-7, y:1-4}，y=4 為前排
 */

export const OPGG_BASE = 'https://op.gg/zh-tw/tft/meta-trends';

/** 把 HTML 中所有 self.__next_f.push([1,"..."]) 串接成 RSC 文字 */
export function rscText(html) {
  const out = [];
  const re = /self\.__next_f\.push\(\[1,"((?:[^"\\]|\\.)*)"\]\)/g;
  let m;
  while ((m = re.exec(html))) {
    try {
      out.push(JSON.parse(`"${m[1]}"`));
    } catch {
      /* ignore broken chunk */
    }
  }
  return out.join('');
}

/** 從 s[k]（{ 或 [）開始，取出括號平衡的 JSON 片段 */
export function extractBalanced(s, k) {
  const open = s[k];
  const close = open === '{' ? '}' : open === '[' ? ']' : null;
  if (!close) return null;
  let depth = 0;
  let inStr = false;
  let esc = false;
  for (let j = k; j < s.length; j++) {
    const c = s[j];
    if (inStr) {
      if (esc) esc = false;
      else if (c === '\\') esc = true;
      else if (c === '"') inStr = false;
      continue;
    }
    if (c === '"') inStr = true;
    else if (c === open) depth++;
    else if (c === close) {
      depth--;
      if (depth === 0) return s.slice(k, j + 1);
    }
  }
  return null;
}

/** 找出 marker 後面第一個 JSON 物件並解析 */
export function jsonAfter(s, marker, from = 0) {
  const i = s.indexOf(marker, from);
  if (i < 0) return null;
  let k = i + marker.length;
  while (k < s.length && s[k] !== '{' && s[k] !== '[') k++;
  const raw = extractBalanced(s, k);
  if (!raw) return null;
  try {
    return JSON.parse(raw);
  } catch {
    return null;
  }
}

/** 解析所有 {"key":"DA_..."} 物件，留下符合 predicate 的 */
export function objectsWithKey(s, predicate) {
  const out = [];
  let i = 0;
  while ((i = s.indexOf('{"key":"', i)) >= 0) {
    const raw = extractBalanced(s, i);
    i += 8;
    if (!raw) continue;
    try {
      const o = JSON.parse(raw);
      if (predicate(o)) out.push(o);
    } catch {
      /* skip */
    }
  }
  return out;
}

const STAT_LABEL = {
  scaleAD: '攻擊力',
  scaleAP: '魔攻',
  scaleAS: '攻速',
  scaleHealth: '生命',
  scaleArmor: '護甲',
  scaleMR: '魔抗',
  scaleCrit: '暴擊率',
  scaleCritMult: '暴擊傷害',
  scaleMana: '魔力',
  scaleDA: '傷害增幅',
  scaleDR: '傷害減免',
  scaleSV: '全能吸血',
  scaleOmnivamp: '全能吸血',
  scaleRange: '攻擊距離',
};

export function cleanText(t = '') {
  return String(t)
    .replace(/%i:([A-Za-z]+)%/g, (_, k) => (STAT_LABEL[k] ? ` ${STAT_LABEL[k]}` : ''))
    .replace(/<br\s*\/?>/gi, '\n')
    .replace(/<[^>]+>/g, '')
    .replace(/[ \t]+/g, ' ')
    .replace(/ +\n/g, '\n')
    .trim();
}

/** OP.GG cell {x:1-7, y:1-4}（y=4 前排）→ { row: 0 前排 … 3 後排, col: 0-6 } */
export function cellToRowCol(cell) {
  if (!cell || typeof cell !== 'object') return null;
  const x = Number(cell.x);
  const y = Number(cell.y);
  if (!(x >= 1 && x <= 7 && y >= 1 && y <= 4)) return null;
  return { row: 4 - y, col: x - 1 };
}

export const ROLE_MAP = { carry: 'carry', tank: 'tank' };

export function normOpggTier(t) {
  const s = String(t ?? '').toUpperCase();
  return ['OP', 'S', 'A', 'B', 'C', 'D'].includes(s) ? s : 'B';
}

/**
 * 從陣容詳細頁的 RSC 取出「champion key → 最晚階段的座標」
 */
export function positionsFromDetail(rsc) {
  const tables = jsonAfter(rsc, '"tables":');
  const i = rsc.indexOf('"early":{');
  if (!tables?.champions || i < 0) return new Map();
  // 往回找包住 "early" 的物件
  let depth = 0;
  let k = i - 1;
  for (; k > 0; k--) {
    if (rsc[k] === '}') depth++;
    else if (rsc[k] === '{') {
      if (depth === 0) break;
      depth--;
    }
  }
  let obj;
  try {
    obj = JSON.parse(extractBalanced(rsc, k));
  } catch {
    return new Map();
  }
  const stages = Object.values(obj)
    .filter((v) => v && typeof v === 'object' && Array.isArray(v.units))
    .sort((a, b) => (b.level ?? 0) - (a.level ?? 0));
  const pos = new Map();
  for (const st of stages) {
    for (const u of st.units) {
      const key = tables.champions[u.champion]?.key;
      const rc = cellToRowCol(u.cell);
      if (key && rc && !pos.has(key)) pos.set(key, rc);
    }
  }
  return pos;
}
