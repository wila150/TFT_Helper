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

/** 還原 RSC 去重引用："$f:1:2:props:children:props:payload:tables:traits:0:levels" → payload.tables.traits[0].levels */
export function resolvePayloadRefs(node, payload, depth = 0) {
  if (depth > 20) return node;
  if (typeof node === 'string' && node.startsWith('$') && node.includes(':payload:')) {
    const parts = node.split(':payload:')[1].split(':');
    let cur = payload;
    for (const p of parts) cur = cur?.[/^\d+$/.test(p) ? Number(p) : p];
    return cur === undefined ? null : resolvePayloadRefs(cur, payload, depth + 1);
  }
  if (Array.isArray(node)) return node.map((x) => resolvePayloadRefs(x, payload, depth + 1));
  if (node && typeof node === 'object') {
    const out = {};
    for (const [k, v] of Object.entries(node)) out[k] = resolvePayloadRefs(v, payload, depth + 1);
    return out;
  }
  return node;
}

const STAT_KEY = {
  scaleAD: 'ad', // %
  scaleAP: 'ap',
  scaleAS: 'as', // %
  scaleHealth: 'hp',
  scaleArmor: 'armor',
  scaleMR: 'mr',
  scaleCrit: 'crit', // %
  scaleMana: 'mana',
  scaleSV: 'omnivamp',
  scaleOmnivamp: 'omnivamp',
  scaleDA: 'dmgAmp',
  scaleDR: 'durability',
};

/** "300 %i:scaleHealth% 20% %i:scaleAS%" → { hp: 300, as: 20 } */
export function parseItemStats(statDescription = '') {
  const out = {};
  const re = /(-?\d+(?:\.\d+)?)\s*%?\s*%i:([A-Za-z]+)%/g;
  let m;
  while ((m = re.exec(statDescription))) {
    const k = STAT_KEY[m[2]];
    if (k) out[k] = (out[k] ?? 0) + Number(m[1]);
  }
  return out;
}

/** 技能描述中「a/b/c %i:scaleAP%」或「a/b/c% %i:scaleAD%」各組裡，2 星數值最大的一組 → 各星級傷害 */
export function parseAbilityDamage(desc = '') {
  const re = /(\d+(?:\.\d+)?)\/(\d+(?:\.\d+)?)\/(\d+(?:\.\d+)?)\s*(%?)\s*%i:scale(AP|AD)%/g;
  let best = null;
  let m;
  while ((m = re.exec(String(desc)))) {
    const vals = [Number(m[1]), Number(m[2]), Number(m[3])];
    const kind = m[5] === 'AP' ? 'ap' : m[4] ? 'adPct' : 'ad';
    // adPct 以 1.5 倍權重比較（百分比數值通常較小但乘上攻擊力）
    const score = vals[1] * (kind === 'adPct' ? 1.5 : 1);
    if (!best || score > best.score) best = { values: vals, kind, score };
  }
  if (!best) return null;
  return { values: best.values, kind: best.kind };
}

/** 陣容詳細頁的分段棋盤：開局 / 前期 / 中期（最終陣容另外存在 comp.champions） */
export function stagesFromDetail(rsc) {
  const tables = jsonAfter(rsc, '"tables":');
  const i = rsc.indexOf('"early":{');
  if (!tables?.champions || i < 0) return [];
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
    return [];
  }
  const toStage = (key, st) => {
    if (!st || !Array.isArray(st.units) || !st.units.length) return null;
    const units = [];
    for (const u of st.units) {
      const id = tables.champions[u.champion]?.key;
      if (!id || units.some((x) => x.id === id)) continue;
      const rc = cellToRowCol(u.cell);
      units.push({ id, row: rc?.row ?? null, col: rc?.col ?? null, star: u.star ?? 1 });
    }
    const play = st.play ?? 0;
    return { key, level: st.level ?? units.length, units, games: play, top4Rate: play ? Math.round(((st.win ?? 0) / play) * 1000) / 1000 : null };
  };
  const early = toStage('early', obj.early);
  const mid = toStage('mid', obj.middle);
  const firstLevel = early?.level ?? mid?.level ?? 99;
  const opening = (Array.isArray(obj.buildUp) ? obj.buildUp : [])
    .filter((b) => (b?.level ?? 99) < firstLevel)
    .sort((a, b) => (a.level ?? 0) - (b.level ?? 0) || (b.play ?? 0) - (a.play ?? 0))[0];
  return [toStage('opening', opening), early, mid].filter(Boolean);
}
