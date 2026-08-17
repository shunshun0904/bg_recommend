/**
 * bgg.js — BoardGameGeek XML API2 client (browser).
 *
 * BGG は CORS ヘッダを返さない場合があるため、
 *   1) 直接アクセス → 2) 公開 CORS リレー
 * の順に自動フォールバックする。成功した経路は sessionStorage に記憶して以降の往復を減らす。
 *
 * 取得結果は localStorage に一定期間キャッシュし、BGG への負荷を抑える。
 */

const API_BASE = 'https://boardgamegeek.com/xmlapi2';

/** 取得経路。上から順に試す。 */
const TRANSPORTS = [
  { id: 'direct', build: (url) => url },
  { id: 'allorigins', build: (url) => `https://api.allorigins.win/raw?url=${encodeURIComponent(url)}` },
  { id: 'corsproxy', build: (url) => `https://corsproxy.io/?url=${encodeURIComponent(url)}` },
];

const CACHE_PREFIX = 'bgg:v1:';
const THING_TTL_MS = 7 * 24 * 60 * 60 * 1000; // 7日
const HOT_TTL_MS = 6 * 60 * 60 * 1000; // 6時間
const TRANSPORT_KEY = 'bgg:transport';

/* ------------------------------------------------------------------ *
 * ストレージ helper（プライベートモード等で失敗しても落ちないように）
 * ------------------------------------------------------------------ */

function safeGet(storage, key) {
  try {
    return storage.getItem(key);
  } catch {
    return null;
  }
}

function safeSet(storage, key, value) {
  try {
    storage.setItem(key, value);
  } catch {
    // 容量超過などは無視（キャッシュは best effort）
  }
}

function cacheRead(key, ttlMs) {
  const raw = safeGet(localStorage, CACHE_PREFIX + key);
  if (!raw) return null;
  try {
    const { t, v } = JSON.parse(raw);
    if (!t || Date.now() - t > ttlMs) return null;
    return v;
  } catch {
    return null;
  }
}

function cacheWrite(key, value) {
  safeSet(localStorage, CACHE_PREFIX + key, JSON.stringify({ t: Date.now(), v: value }));
}

/** 名前 → BGG id の解決結果は事実上不変なので TTL なしで保持する。 */
export function readIdMap() {
  try {
    return JSON.parse(safeGet(localStorage, 'bgg:idmap') || '{}');
  } catch {
    return {};
  }
}

export function writeIdMap(map) {
  safeSet(localStorage, 'bgg:idmap', JSON.stringify(map));
}

/* ------------------------------------------------------------------ *
 * 通信
 * ------------------------------------------------------------------ */

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

function orderedTransports() {
  const preferred = safeGet(sessionStorage, TRANSPORT_KEY);
  if (!preferred) return TRANSPORTS;
  const hit = TRANSPORTS.filter((t) => t.id === preferred);
  return hit.length ? [...hit, ...TRANSPORTS.filter((t) => t.id !== preferred)] : TRANSPORTS;
}

function buildUrl(path, params) {
  const qs = new URLSearchParams(params).toString();
  return `${API_BASE}/${path}${qs ? `?${qs}` : ''}`;
}

/**
 * BGG からテキストを取得する。
 * BGG は生成待ちのとき HTTP 202 を返すので、その場合は待って再試行する。
 */
async function fetchText(path, params, { retries202 = 5 } = {}) {
  const url = buildUrl(path, params);
  let lastError = null;

  for (const transport of orderedTransports()) {
    try {
      for (let attempt = 0; attempt <= retries202; attempt += 1) {
        const res = await fetch(transport.build(url), { headers: { Accept: 'text/xml,application/xml' } });

        if (res.status === 202) {
          await sleep(1500 * (attempt + 1));
          continue;
        }
        if (res.status === 429 || res.status === 503) {
          await sleep(2000 * (attempt + 1));
          continue;
        }
        if (!res.ok) throw new Error(`HTTP ${res.status}`);

        const text = await res.text();
        if (!text.trim()) throw new Error('empty response');

        safeSet(sessionStorage, TRANSPORT_KEY, transport.id);
        return text;
      }
      throw new Error('BGG がまだ準備中です（202 が続きました）');
    } catch (err) {
      lastError = err;
      // 次の経路へフォールバック
    }
  }

  throw new Error(`BGG API に到達できませんでした: ${lastError ? lastError.message : 'unknown'}`);
}

function parseXml(text) {
  const doc = new DOMParser().parseFromString(text, 'text/xml');
  if (doc.querySelector('parsererror')) throw new Error('XML の解析に失敗しました');
  return doc;
}

/* ------------------------------------------------------------------ *
 * XML → プレーンオブジェクト
 * ------------------------------------------------------------------ */

const num = (v) => {
  const n = Number.parseFloat(v);
  return Number.isFinite(n) ? n : null;
};

const attr = (el, name) => (el ? el.getAttribute(name) : null);

function linkValues(item, type) {
  return Array.from(item.querySelectorAll(`link[type="${type}"]`)).map((el) => el.getAttribute('value'));
}

/**
 * suggested_numplayers 投票を集計して
 * 「ベスト人数」「推奨人数」と人数ごとの支持率を返す。BGG ならではの情報。
 */
function parsePlayerPoll(item) {
  const poll = item.querySelector('poll[name="suggested_numplayers"]');
  const byCount = {};
  const best = [];
  const recommended = [];
  if (!poll) return { byCount, best, recommended, votes: 0 };

  const votes = Number.parseInt(attr(poll, 'totalvotes') || '0', 10) || 0;

  Array.from(poll.querySelectorAll('results')).forEach((results) => {
    const label = attr(results, 'numplayers');
    if (!label) return;
    const counts = { Best: 0, Recommended: 0, 'Not Recommended': 0 };
    Array.from(results.querySelectorAll('result')).forEach((r) => {
      const key = attr(r, 'value');
      if (key in counts) counts[key] = Number.parseInt(attr(r, 'numvotes') || '0', 10) || 0;
    });
    const total = counts.Best + counts.Recommended + counts['Not Recommended'];
    if (!total) return;

    const entry = {
      best: counts.Best / total,
      recommended: counts.Recommended / total,
      notRecommended: counts['Not Recommended'] / total,
      votes: total,
    };
    byCount[label] = entry;

    // "4" や "6+" のようなラベル。数値化できるものだけ best/recommended 判定に使う。
    const n = Number.parseInt(label, 10);
    if (Number.isFinite(n)) {
      if (counts.Best > counts.Recommended && counts.Best > counts['Not Recommended']) best.push(n);
      if (counts.Best + counts.Recommended > counts['Not Recommended']) recommended.push(n);
    }
  });

  return { byCount, best, recommended, votes };
}

function parseRanks(item) {
  const ranks = {};
  let overall = null;
  Array.from(item.querySelectorAll('rank')).forEach((r) => {
    const name = attr(r, 'name');
    const value = Number.parseInt(attr(r, 'value') || '', 10);
    if (!name || !Number.isFinite(value)) return;
    ranks[name] = { value, friendly: attr(r, 'friendlyname') };
    if (name === 'boardgame') overall = value;
  });
  return { ranks, overall };
}

/**
 * BGG の description は HTML 実体参照で二重エスケープされており、
 * 復号すると <b> や <br/> がそのまま出てくる。復号 → タグ除去の順で処理する。
 */
function stripHtml(text) {
  if (!text) return '';
  const el = document.createElement('textarea');
  el.innerHTML = text;
  return el.value
    .replace(/<br\s*\/?>/gi, ' ')
    .replace(/<[^>]+>/g, '')
    .replace(/\s+/g, ' ')
    .trim();
}

function parseThingItem(item) {
  const stats = item.querySelector('statistics > ratings');
  const { ranks, overall } = parseRanks(item);
  const poll = parsePlayerPoll(item);
  const ageP = item.querySelector('poll[name="suggested_playerage"]');

  return {
    id: Number.parseInt(attr(item, 'id') || '0', 10),
    name: attr(item.querySelector('name[type="primary"]'), 'value') || '(no name)',
    year: num(attr(item.querySelector('yearpublished'), 'value')),
    minPlayers: num(attr(item.querySelector('minplayers'), 'value')),
    maxPlayers: num(attr(item.querySelector('maxplayers'), 'value')),
    playTime: num(attr(item.querySelector('playingtime'), 'value')),
    minTime: num(attr(item.querySelector('minplaytime'), 'value')),
    maxTime: num(attr(item.querySelector('maxplaytime'), 'value')),
    minAge: num(attr(item.querySelector('minage'), 'value')),
    ageVotes: ageP ? Number.parseInt(attr(ageP, 'totalvotes') || '0', 10) : 0,
    image: item.querySelector('image')?.textContent || null,
    thumbnail: item.querySelector('thumbnail')?.textContent || null,
    description: stripHtml(item.querySelector('description')?.textContent || '').slice(0, 700),
    categories: linkValues(item, 'boardgamecategory'),
    mechanics: linkValues(item, 'boardgamemechanic'),
    families: linkValues(item, 'boardgamefamily').slice(0, 12),
    designers: linkValues(item, 'boardgamedesigner').slice(0, 4),
    publishers: linkValues(item, 'boardgamepublisher').slice(0, 3),
    rating: num(attr(stats?.querySelector('average'), 'value')),
    bayes: num(attr(stats?.querySelector('bayesaverage'), 'value')),
    weight: num(attr(stats?.querySelector('averageweight'), 'value')),
    usersRated: num(attr(stats?.querySelector('usersrated'), 'value')),
    owned: num(attr(stats?.querySelector('owned'), 'value')),
    rank: overall,
    ranks,
    poll,
    fetchedAt: Date.now(),
  };
}

/* ------------------------------------------------------------------ *
 * 公開 API
 * ------------------------------------------------------------------ */

/**
 * thing エンドポイントで複数 ID をまとめて取得（stats 付き）。
 * キャッシュ済みのものはネットワークに出ない。
 */
export async function fetchThings(ids, { batchSize = 20, onBatch } = {}) {
  const unique = [...new Set(ids.filter(Boolean))];
  const out = new Map();
  const missing = [];

  unique.forEach((id) => {
    const cached = cacheRead(`thing:${id}`, THING_TTL_MS);
    if (cached) out.set(id, cached);
    else missing.push(id);
  });

  if (out.size && onBatch) onBatch([...out.values()], { fromCache: true });

  for (let i = 0; i < missing.length; i += batchSize) {
    const chunk = missing.slice(i, i + batchSize);
    const xml = await fetchText('thing', { id: chunk.join(','), stats: 1 });
    const doc = parseXml(xml);
    const parsed = Array.from(doc.querySelectorAll('item')).map(parseThingItem);
    parsed.forEach((game) => {
      cacheWrite(`thing:${game.id}`, game);
      out.set(game.id, game);
    });
    if (onBatch) onBatch(parsed, { fromCache: false });
    if (i + batchSize < missing.length) await sleep(600); // BGG への配慮
  }

  return out;
}

/** 完全一致検索でタイトルから BGG id を引く。 */
export async function searchExact(name) {
  const tryQuery = async (params) => {
    const doc = parseXml(await fetchText('search', params));
    const item = doc.querySelector('item[type="boardgame"]');
    return item ? Number.parseInt(attr(item, 'id') || '', 10) : null;
  };

  let id = await tryQuery({ query: name, type: 'boardgame', exact: 1 });
  if (!id) id = await tryQuery({ query: name, type: 'boardgame' });
  return Number.isFinite(id) ? id : null;
}

/** BGG Hotness（今アツいゲーム）。 */
export async function fetchHotness(limit = 12) {
  const cached = cacheRead('hot', HOT_TTL_MS);
  if (cached) return cached.slice(0, limit);

  const doc = parseXml(await fetchText('hot', { type: 'boardgame' }));
  const items = Array.from(doc.querySelectorAll('item')).map((el) => ({
    id: Number.parseInt(attr(el, 'id') || '0', 10),
    rank: Number.parseInt(attr(el, 'rank') || '0', 10),
    name: attr(el.querySelector('name'), 'value'),
    year: num(attr(el.querySelector('yearpublished'), 'value')),
    thumbnail: attr(el.querySelector('thumbnail'), 'value'),
  }));
  cacheWrite('hot', items);
  return items.slice(0, limit);
}

/** BGG ユーザーの所有コレクション（202 キュー対応）。 */
export async function fetchCollection(username) {
  const key = `collection:${username.toLowerCase()}`;
  const cached = cacheRead(key, 24 * 60 * 60 * 1000);
  if (cached) return cached;

  const xml = await fetchText(
    'collection',
    { username, subtype: 'boardgame', own: 1, stats: 1, excludesubtype: 'boardgameexpansion' },
    { retries202: 8 },
  );
  const doc = parseXml(xml);
  if (doc.querySelector('errors')) throw new Error('そのユーザー名は見つかりませんでした');

  const items = Array.from(doc.querySelectorAll('item')).map((el) => ({
    id: Number.parseInt(attr(el, 'objectid') || '0', 10),
    name: el.querySelector('name')?.textContent || '',
    myRating: num(attr(el.querySelector('stats > rating'), 'value')),
  }));
  cacheWrite(key, items);
  return items;
}

export const bggGameUrl = (id) => `https://boardgamegeek.com/boardgame/${id}`;
