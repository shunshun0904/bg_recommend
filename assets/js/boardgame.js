/**
 * boardgame.js — 「ボドゲレコメンド」ページの UI。
 *
 * 流れ:
 *   1. カタログ（タイトル一覧）を BGG の id に解決する
 *   2. BGG XML API2 の thing?stats=1 で各ゲームの実データを取得する
 *   3. 5問の診断に答えてもらい、そのデータでスコアリングして並べる
 *
 * 診断は BGG の読み込みを待たずに進められる（裏で読み込みが進む）。
 */

import { CATALOG } from './catalog.js';
import { recommend, buildMechanicBoost, timeLabel } from './recommend.js';
import {
  fetchThings,
  searchExact,
  fetchHotness,
  fetchCollection,
  readIdMap,
  writeIdMap,
  bggGameUrl,
} from './bgg.js';

/* ------------------------------------------------------------------ *
 * 診断の設問
 * ------------------------------------------------------------------ */

const STEPS = [
  {
    key: 'players',
    title: '何人で遊びますか？',
    sub: 'BGG の「この人数がベスト」投票を使って選びます',
    options: [
      { value: '2', emoji: '👫', label: '2人', sub: '夫婦・カップル・友人と' },
      { value: '3-4', emoji: '👨‍👩‍👧', label: '3〜4人', sub: 'いちばん選択肢が多い' },
      { value: '5+', emoji: '🎉', label: '5人以上', sub: '大人数で盛り上がる' },
      { value: 'any', emoji: '🤷', label: '決まってない', sub: '幅広く提案します' },
    ],
  },
  {
    key: 'time',
    title: 'どのくらいの時間、遊べそうですか？',
    sub: '1回あたりの目安です',
    options: [
      { value: 'short', emoji: '⚡', label: '〜30分', sub: 'サクッと1ゲーム' },
      { value: 'mid', emoji: '☕', label: '30〜60分', sub: 'ちょうどいい長さ' },
      { value: 'long', emoji: '🌙', label: '60分以上', sub: 'じっくり腰を据えて' },
      { value: 'any', emoji: '🤷', label: 'こだわらない', sub: '' },
    ],
  },
  {
    key: 'exp',
    title: 'ボードゲームの経験は？',
    sub: 'BGG の「ルールの重さ（1〜5）」の目安を決めます',
    options: [
      { value: 'first', emoji: '🌱', label: 'ほぼ初めて', sub: '人生ゲーム・UNOくらい' },
      { value: 'few', emoji: '🎲', label: '何回か遊んだ', sub: 'カタンや人狼は知ってる' },
      { value: 'some', emoji: '🧠', label: 'そこそこ好き', sub: 'もう少し歯ごたえが欲しい' },
    ],
  },
  {
    key: 'vibes',
    title: 'どんな時間を過ごしたいですか？',
    sub: '複数選べます（BGG のカテゴリ・メカニクスと照合します）',
    multi: true,
    options: [
      { value: 'party', emoji: '🥳', label: 'わいわい', sub: '笑って盛り上がる' },
      { value: 'think', emoji: '♟', label: 'じっくり考える', sub: '戦略を組み立てる' },
      { value: 'coop', emoji: '🤝', label: 'みんなで協力', sub: '勝つときは全員で' },
      { value: 'negotiation', emoji: '🎭', label: '駆け引き', sub: '交渉・ハッタリ' },
      { value: 'theme', emoji: '🗺', label: '世界観に浸る', sub: '物語や雰囲気を味わう' },
      { value: 'puzzle', emoji: '🧩', label: 'パズル・箱庭', sub: '並べて作るのが好き' },
    ],
  },
  {
    key: 'who',
    title: '誰と遊びますか？',
    sub: 'BGG の対象年齢や人数レンジを考慮します',
    options: [
      { value: 'family', emoji: '👨‍👩‍👧‍👦', label: '家族・子ども', sub: '年齢配慮あり' },
      { value: 'friends', emoji: '🍻', label: '友人', sub: '' },
      { value: 'couple', emoji: '💑', label: 'パートナーと2人', sub: '2人用の名作を優先' },
      { value: 'work', emoji: '🏢', label: '職場・イベント', sub: '大人数向けを優先' },
    ],
  },
];

/* ------------------------------------------------------------------ *
 * 状態
 * ------------------------------------------------------------------ */

const state = {
  stepIndex: 0,
  answers: { players: null, time: null, exp: null, vibes: [], who: null },
  games: [], // BGG から取得済みのゲーム（meta 付き）
  loading: true,
  loadError: null,
  submitted: false,
  mechanicBoost: new Map(),
  excludeIds: null,
  collectionLabel: null,
};

const $ = (sel) => document.querySelector(sel);

const normalize = (s) =>
  (s || '')
    .toLowerCase()
    .replace(/[‘’“”]/g, '')
    .replace(/[^a-z0-9]/g, '');

/** BGG から返ってきた名前が、期待するタイトルと同じものか判定する。 */
function nameMatches(expected, actual) {
  const a = normalize(expected);
  const b = normalize(actual);
  if (!a || !b) return false;
  if (a === b) return true;
  const shorter = a.length <= b.length ? a : b;
  const longer = a.length <= b.length ? b : a;
  return shorter.length >= 5 && longer.startsWith(shorter);
}

/* ------------------------------------------------------------------ *
 * BGG データの読み込み
 * ------------------------------------------------------------------ */

function setStatus(text, kind = '') {
  const el = $('#status');
  if (!el) return;
  el.className = `status ${kind}`.trim();
  el.querySelector('.status-text').textContent = text;
}

function attachMeta(game, meta) {
  return Object.assign(game, { meta });
}

/**
 * data/ids.json（scripts/resolve-ids.mjs が生成）があれば id の種として使う。
 * なくても動く。
 */
async function loadIdSeed() {
  try {
    const res = await fetch('data/ids.json', { cache: 'no-cache' });
    if (!res.ok) return {};
    const json = await res.json();
    return json && typeof json === 'object' ? json : {};
  } catch {
    return {};
  }
}

async function loadGames() {
  state.games = []; // 再読み込み時に二重登録しないように
  const idMap = { ...(await loadIdSeed()), ...readIdMap() };

  // 1) 既知の id（カタログ + 過去に解決したもの）でまとめて取得
  const known = [];
  const unresolved = [];
  CATALOG.forEach((entry) => {
    const id = idMap[entry.name] ?? entry.id;
    if (id) known.push({ entry, id });
    else unresolved.push(entry);
  });

  const byId = new Map();
  const mismatched = [];
  let received = 0;

  setStatus(`BGG から ${CATALOG.length} 作品のデータを取得しています…`);

  try {
    const fetched = await fetchThings(
      known.map((k) => k.id),
      {
        onBatch: (batch) => {
          received += batch.length;
          setStatus(`BGG からデータを取得中… ${received} / ${known.length} 作品`);
        },
      },
    );
    fetched.forEach((g) => byId.set(g.id, g));
  } catch (err) {
    state.loadError = err;
    setStatus(
      `BGG に接続できませんでした（${err.message}）。時間をおいて再試行してください。`,
      'error',
    );
    state.loading = false;
    render();
    return;
  }

  known.forEach(({ entry, id }) => {
    const game = byId.get(id);
    if (game && nameMatches(entry.name, game.name)) {
      state.games.push(attachMeta(game, entry));
      idMap[entry.name] = id;
    } else {
      // id が違っていた（あるいは取得できなかった）ので検索でやり直す
      mismatched.push(entry);
    }
  });

  state.loading = false;
  render();

  // 2) 未解決ぶんはタイトル検索で id を引き当てて追加読み込み（バックグラウンド）
  const toResolve = [...unresolved, ...mismatched];
  if (toResolve.length) {
    setStatus(`${state.games.length} 作品を読み込み済み。残り ${toResolve.length} 作品を検索中…`);
    const resolved = [];
    let done = 0;

    for (const entry of toResolve) {
      try {
        const id = await searchExact(entry.name);
        if (id) {
          idMap[entry.name] = id;
          resolved.push({ entry, id });
        }
      } catch {
        // 1件失敗しても止めない
      }
      done += 1;
      if (done % 5 === 0) {
        writeIdMap(idMap); // 途中で離脱しても次回に活きるよう小まめに保存
        setStatus(`${state.games.length} 作品を読み込み済み。追加のタイトルを検索中… (${done}/${toResolve.length})`);
      }
      await new Promise((r) => setTimeout(r, 350)); // BGG への配慮
    }

    if (resolved.length) {
      try {
        const fetched = await fetchThings(resolved.map((r) => r.id));
        resolved.forEach(({ entry, id }) => {
          const game = fetched.get(id);
          if (game && !state.games.some((g) => g.id === id)) {
            state.games.push(attachMeta(game, entry));
          }
        });
      } catch {
        /* 追加ぶんの失敗は致命的ではない */
      }
    }
  }

  writeIdMap(idMap);
  setStatus(`BGG から ${state.games.length} 作品の最新データを読み込みました。`, 'done');
  render();
}

/* ------------------------------------------------------------------ *
 * 診断 UI
 * ------------------------------------------------------------------ */

function renderQuiz() {
  const host = $('#quiz');
  const step = STEPS[state.stepIndex];
  const progress = ((state.stepIndex + (state.submitted ? 1 : 0)) / STEPS.length) * 100;
  const current = state.answers[step.key];

  const isSelected = (value) =>
    step.multi ? (current || []).includes(value) : current === value;

  host.innerHTML = `
    <div class="quiz-progress"><span style="width:${progress}%"></span></div>
    <div class="step-head">
      <div class="step-no">STEP ${state.stepIndex + 1} / ${STEPS.length}</div>
      <h2>${step.title}</h2>
      <p>${step.sub}</p>
    </div>
    <div class="options" role="group" aria-label="${step.title}">
      ${step.options
        .map(
          (o) => `
        <button type="button" class="option" data-value="${o.value}" aria-pressed="${isSelected(o.value)}">
          <span class="emoji" aria-hidden="true">${o.emoji}</span>
          <span class="label">${o.label}</span>
          ${o.sub ? `<span class="sub">${o.sub}</span>` : ''}
        </button>`,
        )
        .join('')}
    </div>
    <div class="quiz-nav">
      <button type="button" class="btn btn-ghost" id="back" ${state.stepIndex === 0 ? 'disabled' : ''}>戻る</button>
      <button type="button" class="btn btn-primary" id="next">
        ${state.stepIndex === STEPS.length - 1 ? 'おすすめを見る 🎲' : '次へ'}
      </button>
    </div>
  `;

  host.querySelectorAll('.option').forEach((btn) => {
    btn.addEventListener('click', () => {
      const { value } = btn.dataset;
      if (step.multi) {
        const list = new Set(state.answers[step.key] || []);
        if (list.has(value)) list.delete(value);
        else list.add(value);
        state.answers[step.key] = [...list];
        renderQuiz();
      } else {
        state.answers[step.key] = value;
        if (state.stepIndex < STEPS.length - 1) {
          state.stepIndex += 1;
          renderQuiz();
        } else {
          submit();
        }
      }
    });
  });

  host.querySelector('#back').addEventListener('click', () => {
    if (state.stepIndex > 0) {
      state.stepIndex -= 1;
      renderQuiz();
    }
  });

  host.querySelector('#next').addEventListener('click', () => {
    if (state.stepIndex < STEPS.length - 1) {
      state.stepIndex += 1;
      renderQuiz();
    } else {
      submit();
    }
  });
}

function submit() {
  state.submitted = true;
  render();
  $('#results')?.scrollIntoView({ behavior: 'smooth', block: 'start' });
}

/* ------------------------------------------------------------------ *
 * 結果の描画
 * ------------------------------------------------------------------ */

const escapeHtml = (s) =>
  String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

function statTags(g) {
  const tags = [];
  if (g.minPlayers && g.maxPlayers) {
    tags.push(g.minPlayers === g.maxPlayers ? `${g.minPlayers}人専用` : `${g.minPlayers}〜${g.maxPlayers}人`);
  }
  tags.push(timeLabel(g));
  if (g.minAge) tags.push(`${g.minAge}歳〜`);
  if (g.weight) tags.push(`重さ ${g.weight.toFixed(1)}/5`);
  if (g.rating) tags.push(`BGG ${g.rating.toFixed(1)}`);
  if (g.rank) tags.push(`総合${g.rank}位`);
  if (g.year) tags.push(`${g.year}年`);
  return tags;
}

function gameCard(result, index) {
  const { game, meta } = result;
  const cover = game.thumbnail || game.image;
  return `
    <article class="card game">
      ${
        cover
          ? `<img class="cover" src="${escapeHtml(cover)}" alt="" loading="lazy" decoding="async">`
          : '<div class="cover-fallback" aria-hidden="true">🎲</div>'
      }
      <div>
        <div class="game-top">
          <div>
            <h3>
              ${escapeHtml(meta.ja || game.name)}
              <span class="en">${escapeHtml(game.name)}</span>
            </h3>
          </div>
          <div class="match">
            <div class="num">${result.score}<small>%</small></div>
            <div class="cap">MATCH</div>
          </div>
        </div>
        ${meta.note ? `<p class="note">${escapeHtml(meta.note)}</p>` : ''}
        <ul class="reasons">
          ${result.reasons
            .slice(0, 4)
            .map(
              (r) =>
                `<li class="${r.strong ? 'strong' : ''}"><span class="ic" aria-hidden="true">${r.icon}</span><span>${escapeHtml(r.text)}</span></li>`,
            )
            .join('')}
        </ul>
        ${
          result.caveats.length
            ? `<div class="caveats">${result.caveats.map((c) => `<p>💡 ${escapeHtml(c)}</p>`).join('')}</div>`
            : ''
        }
        <div class="stat-row">${statTags(game).map((t) => `<span class="tag">${escapeHtml(t)}</span>`).join('')}</div>
        <div class="game-actions">
          <button type="button" class="btn btn-ghost" data-detail="${game.id}">くわしく見る</button>
          <a class="btn btn-ghost" href="${bggGameUrl(game.id)}" target="_blank" rel="noopener noreferrer">BGG で見る ↗</a>
        </div>
      </div>
    </article>
  `;
}

function skeletonCard() {
  return `
    <article class="card game">
      <div class="cover-fallback skeleton"></div>
      <div>
        <div class="skeleton" style="height:20px;width:52%"></div>
        <div class="skeleton" style="height:13px;width:34%;margin-top:8px"></div>
        <div class="skeleton" style="height:13px;width:78%;margin-top:14px"></div>
        <div class="skeleton" style="height:13px;width:64%;margin-top:6px"></div>
      </div>
    </article>`;
}

function renderResults() {
  const host = $('#results');
  if (!state.submitted) {
    host.innerHTML = '';
    return;
  }

  if (state.loading && state.games.length === 0) {
    host.innerHTML = `
      <div class="results-head"><div><h2>BGG のデータを待っています…</h2>
      <p>ボードゲームの実データを取りに行っています。もう少しだけお待ちください。</p></div></div>
      <div class="game-list">${skeletonCard().repeat(3)}</div>`;
    return;
  }

  if (state.games.length === 0) {
    host.innerHTML = `
      <div class="card" style="padding:24px">
        <h2 style="margin-top:0">データを取得できませんでした</h2>
        <p style="color:var(--text-soft)">
          BGG（BoardGameGeek）のサーバーに接続できませんでした。ネットワーク環境や拡張機能のブロックが原因かもしれません。
        </p>
        <button type="button" class="btn btn-primary" id="retry">もう一度読み込む</button>
      </div>`;
    host.querySelector('#retry')?.addEventListener('click', () => {
      state.loading = true;
      state.loadError = null;
      render();
      loadGames();
    });
    return;
  }

  const ranked = recommend(state.games, state.answers, {
    excludeIds: state.excludeIds,
    mechanicBoost: state.mechanicBoost,
  });
  const top = ranked.slice(0, 6);
  const alsoRan = ranked.slice(6, 12);

  host.innerHTML = `
    <div class="results-head">
      <div>
        <h2>あなたに向いていそうな ${top.length} 作品</h2>
        <p>
          ${state.games.length} 作品を BGG の実データで採点しました${state.collectionLabel ? ` / ${escapeHtml(state.collectionLabel)}` : ''}
          ${state.loading ? ' ・まだ読み込み中の作品があります' : ''}
        </p>
      </div>
      <button type="button" class="btn btn-ghost" id="redo">条件を変える</button>
    </div>
    <div class="game-list">${top.map(gameCard).join('')}</div>
    ${
      alsoRan.length
        ? `<details style="margin-top:22px">
             <summary style="cursor:pointer;font-weight:700">もう少し候補を見る（${alsoRan.length}件）</summary>
             <div class="game-list" style="margin-top:16px">${alsoRan.map(gameCard).join('')}</div>
           </details>`
        : ''
    }`;

  host.querySelector('#redo')?.addEventListener('click', () => {
    state.submitted = false;
    state.stepIndex = 0;
    render();
    document.querySelector('#quiz').scrollIntoView({ behavior: 'smooth', block: 'center' });
  });

  host.querySelectorAll('[data-detail]').forEach((btn) => {
    btn.addEventListener('click', () => openDetail(Number(btn.dataset.detail)));
  });
}

/* ------------------------------------------------------------------ *
 * 詳細ダイアログ
 * ------------------------------------------------------------------ */

function openDetail(id) {
  const game = state.games.find((g) => g.id === id);
  if (!game) return;
  const meta = game.meta || {};
  const dlg = $('#detail');

  const bestCounts = (game.poll?.best || []).sort((a, b) => a - b);
  const topMech = (game.mechanics || []).slice(0, 6);

  dlg.innerHTML = `
    <button type="button" class="btn btn-ghost close" id="dlg-close" aria-label="閉じる">✕</button>
    <div class="dl-body">
      <h3>${escapeHtml(meta.ja || game.name)}</h3>
      <div style="color:var(--text-mute);font-size:13px">${escapeHtml(game.name)}${game.year ? ` (${game.year})` : ''}</div>
      <div class="meta-grid">
        <div><div class="k">人数</div><div class="v">${game.minPlayers === game.maxPlayers ? `${game.minPlayers}人専用` : `${game.minPlayers}〜${game.maxPlayers}人`}</div></div>
        <div><div class="k">プレイ時間</div><div class="v">${timeLabel(game)}</div></div>
        <div><div class="k">ルールの重さ</div><div class="v">${game.weight ? `${game.weight.toFixed(2)} / 5` : '—'}</div></div>
        <div><div class="k">BGG 評価</div><div class="v">${game.rating ? game.rating.toFixed(2) : '—'}</div></div>
        <div><div class="k">総合ランク</div><div class="v">${game.rank ? `${game.rank}位` : '—'}</div></div>
        <div><div class="k">対象年齢</div><div class="v">${game.minAge ? `${game.minAge}歳〜` : '—'}</div></div>
      </div>
      ${bestCounts.length ? `<p style="font-size:13.5px;margin:0 0 10px"><strong>BGG 投票でのベスト人数:</strong> ${bestCounts.join('人 / ')}人</p>` : ''}
      ${game.designers?.length ? `<p style="font-size:13.5px;margin:0 0 10px"><strong>デザイナー:</strong> ${escapeHtml(game.designers.join(', '))}</p>` : ''}
      ${topMech.length ? `<div class="stat-row" style="margin-bottom:14px">${topMech.map((m) => `<span class="tag">${escapeHtml(m)}</span>`).join('')}</div>` : ''}
      <p class="desc">${escapeHtml(game.description || '（BGG に説明文がありません）')}${game.description && game.description.length >= 695 ? '…' : ''}</p>
      <div class="game-actions">
        <a class="btn btn-primary" href="${bggGameUrl(game.id)}" target="_blank" rel="noopener noreferrer">BGG のページを開く ↗</a>
      </div>
    </div>`;

  dlg.querySelector('#dlg-close').addEventListener('click', () => dlg.close());
  dlg.showModal();
}

/* ------------------------------------------------------------------ *
 * BGG Hotness
 * ------------------------------------------------------------------ */

async function loadHotness() {
  const host = $('#hot-strip');
  if (!host) return;
  try {
    const items = await fetchHotness(14);
    if (!items.length) throw new Error('empty');
    host.innerHTML = items
      .map(
        (it) => `
      <a class="hot-item" href="${bggGameUrl(it.id)}" target="_blank" rel="noopener noreferrer">
        ${it.thumbnail ? `<img src="${escapeHtml(it.thumbnail)}" alt="" loading="lazy" decoding="async">` : '<div class="ph"></div>'}
        <div class="rk">#${it.rank}</div>
        <div class="nm">${escapeHtml(it.name)}</div>
      </a>`,
      )
      .join('');
  } catch {
    host.closest('.hotness')?.remove();
  }
}

/* ------------------------------------------------------------------ *
 * BGG コレクション連携（任意）
 * ------------------------------------------------------------------ */

function setupCollection() {
  const form = $('#collection-form');
  if (!form) return;

  form.addEventListener('submit', async (e) => {
    e.preventDefault();
    const input = $('#bgg-user');
    const msg = $('#collection-msg');
    const username = input.value.trim();
    if (!username) return;

    msg.textContent = 'BGG からコレクションを取得しています…（初回は少し時間がかかります）';
    try {
      const owned = await fetchCollection(username);
      if (!owned.length) {
        msg.textContent = 'このユーザーの所有ゲームが見つかりませんでした。';
        return;
      }

      state.excludeIds = new Set(owned.map((o) => o.id));

      // 高評価をつけた作品からメカニクスの好みを学習する
      const favorites = owned
        .filter((o) => (o.myRating || 0) >= 8)
        .sort((a, b) => (b.myRating || 0) - (a.myRating || 0))
        .slice(0, 8);

      if (favorites.length) {
        const things = await fetchThings(favorites.map((f) => f.id));
        state.mechanicBoost = buildMechanicBoost([...things.values()]);
      }

      state.collectionLabel = `${username} さんの所有 ${owned.length} 作品を除外${favorites.length ? `・高評価 ${favorites.length} 作品の傾向を反映` : ''}`;
      msg.textContent = state.collectionLabel;
      render();
    } catch (err) {
      msg.textContent = `取得できませんでした: ${err.message}`;
    }
  });
}

/* ------------------------------------------------------------------ *
 * 起動
 * ------------------------------------------------------------------ */

function render() {
  renderQuiz();
  renderResults();
}

render();
setupCollection();
loadGames();
loadHotness();
