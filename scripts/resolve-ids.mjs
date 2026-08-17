#!/usr/bin/env node
/**
 * scripts/resolve-ids.mjs
 *
 * カタログのタイトルを BGG の id に解決して data/ids.json に書き出す。
 * このファイルがあると、ページの初回表示時に走る「タイトル検索」を丸ごと省略できる。
 *
 *   node scripts/resolve-ids.mjs
 *
 * 注意: BoardGameGeek に直接アクセスできるネットワークから実行してください。
 *       （CI やサンドボックスでは外向き通信が塞がれていることがあります）
 */

import { writeFile, mkdir } from 'node:fs/promises';
import { dirname, resolve } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

const HERE = dirname(fileURLToPath(import.meta.url));
const ROOT = resolve(HERE, '..');
const API = 'https://boardgamegeek.com/xmlapi2';

const { CATALOG } = await import(pathToFileURL(resolve(ROOT, 'assets/js/catalog.js')).href);

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const normalize = (s) => (s || '').toLowerCase().replace(/[^a-z0-9]/g, '');

function nameMatches(expected, actual) {
  const a = normalize(expected);
  const b = normalize(actual);
  if (!a || !b) return false;
  if (a === b) return true;
  const [short, long] = a.length <= b.length ? [a, b] : [b, a];
  return short.length >= 5 && long.startsWith(short);
}

/** BGG は生成待ちに 202 を返すので待って再試行する。 */
async function get(path, params) {
  const url = `${API}/${path}?${new URLSearchParams(params)}`;
  for (let attempt = 0; attempt < 6; attempt += 1) {
    const res = await fetch(url, { headers: { Accept: 'text/xml' } });
    if (res.status === 202 || res.status === 429 || res.status === 503) {
      await sleep(1500 * (attempt + 1));
      continue;
    }
    if (!res.ok) throw new Error(`HTTP ${res.status} for ${url}`);
    return res.text();
  }
  throw new Error(`BGG が応答しませんでした: ${url}`);
}

/** thing のレスポンスから id → primary name を取り出す（属性の抜き出しのみ）。 */
function parseThingNames(xml) {
  const out = new Map();
  for (const block of xml.split(/<item\b/).slice(1)) {
    const id = block.match(/\bid="(\d+)"/)?.[1];
    const name = block.match(/<name[^>]*type="primary"[^>]*value="([^"]*)"/)?.[1];
    if (id && name) out.set(Number(id), decodeXml(name));
  }
  return out;
}

function parseFirstSearchId(xml) {
  const id = xml.match(/<item[^>]*type="boardgame"[^>]*\bid="(\d+)"/)?.[1];
  return id ? Number(id) : null;
}

const decodeXml = (s) =>
  s
    .replace(/&amp;/g, '&')
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&quot;/g, '"')
    .replace(/&#0?39;/g, "'")
    .replace(/&#(\d+);/g, (_, d) => String.fromCodePoint(Number(d)));

const ids = {};
const needsSearch = [];

// 1) カタログに書かれた id をまとめて検証する
const withId = CATALOG.filter((e) => e.id);
for (let i = 0; i < withId.length; i += 20) {
  const chunk = withId.slice(i, i + 20);
  const names = parseThingNames(await get('thing', { id: chunk.map((c) => c.id).join(','), stats: 0 }));
  chunk.forEach((entry) => {
    const actual = names.get(entry.id);
    if (actual && nameMatches(entry.name, actual)) {
      ids[entry.name] = entry.id;
      console.log(`  ok    ${entry.id}\t${entry.name}`);
    } else {
      console.log(`  検証NG ${entry.id}\t${entry.name} → BGG は "${actual ?? '(該当なし)'}" を返しました`);
      needsSearch.push(entry);
    }
  });
  await sleep(700);
}

// 2) id 未設定 / 不一致のものはタイトル検索で引き当てる
needsSearch.push(...CATALOG.filter((e) => !e.id));

for (const entry of needsSearch) {
  try {
    let id = parseFirstSearchId(await get('search', { query: entry.name, type: 'boardgame', exact: 1 }));
    if (!id) {
      await sleep(700);
      id = parseFirstSearchId(await get('search', { query: entry.name, type: 'boardgame' }));
    }
    if (id) {
      ids[entry.name] = id;
      console.log(`  検索  ${id}\t${entry.name}`);
    } else {
      console.warn(`  未解決\t${entry.name}`);
    }
  } catch (err) {
    console.warn(`  失敗\t${entry.name}: ${err.message}`);
  }
  await sleep(700);
}

await mkdir(resolve(ROOT, 'data'), { recursive: true });
await writeFile(resolve(ROOT, 'data/ids.json'), `${JSON.stringify(ids, null, 2)}\n`, 'utf8');

console.log(`\n${Object.keys(ids).length} / ${CATALOG.length} 件を data/ids.json に書き出しました。`);
