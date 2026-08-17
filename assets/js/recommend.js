/**
 * recommend.js — 診断の回答と BGG データからマッチ度を計算する。
 *
 * 使う BGG データ:
 *   - minplayers / maxplayers
 *   - suggested_numplayers 投票（人数ごとの Best / Recommended 比率）
 *   - minplaytime / maxplaytime / playingtime
 *   - statistics.averageweight（ルールの重さ 1〜5）
 *   - statistics.bayesaverage（ランキング用の補正済み評価）
 *   - boardgamecategory / boardgamemechanic
 *   - minage
 */

import { deriveVibes } from './catalog.js';

const clamp = (v, lo, hi) => Math.min(hi, Math.max(lo, v));

/** 回答 → 想定人数の配列 */
function targetPlayerCounts(answer) {
  switch (answer) {
    case '2':
      return [2];
    case '3-4':
      return [3, 4];
    case '5+':
      return [5, 6, 7];
    default:
      return [2, 3, 4, 5];
  }
}

/** 回答 → 希望プレイ時間の範囲（分） */
function targetTimeRange(answer) {
  switch (answer) {
    case 'short':
      return [0, 30];
    case 'mid':
      return [30, 60];
    case 'long':
      return [60, 180];
    default:
      return [0, 180];
  }
}

/** 回答 → 目安のルールの重さ（BGG averageweight, 1〜5） */
function targetWeight(answer) {
  switch (answer) {
    case 'first':
      return { ideal: 1.5, spread: 0.6, ceiling: 2.6 };
    case 'few':
      return { ideal: 2.2, spread: 0.7, ceiling: 3.3 };
    case 'some':
      return { ideal: 3.1, spread: 0.9, ceiling: 5 };
    default:
      return { ideal: 2.2, spread: 1.0, ceiling: 5 };
  }
}

/* ------------------------------------------------------------------ *
 * 各スコア成分
 * ------------------------------------------------------------------ */

/** 人数適性（最大 30 点）。BGG の人数投票を最優先で使う。 */
function scorePlayers(game, answer) {
  const targets = targetPlayerCounts(answer);
  const min = game.minPlayers || 1;
  const max = game.maxPlayers || 99;

  let best = { score: 0, count: null, bestRatio: 0, okRatio: 0, hasPoll: false, supported: false };

  targets.forEach((n) => {
    const supported = n >= min && n <= max;
    const poll = game.poll?.byCount?.[String(n)];
    let score;
    let bestRatio = 0;
    let okRatio = 0;

    if (poll && poll.votes >= 5) {
      bestRatio = poll.best;
      okRatio = clamp(poll.best + poll.recommended, 0, 1);
      // Best 票を重く、Recommended を半分の重みで評価
      const blended = clamp(poll.best + poll.recommended * 0.5, 0, 1);
      score = supported ? 8 + 22 * blended : 22 * blended * 0.3;
    } else {
      score = supported ? 20 : 0;
    }

    if (score > best.score) {
      best = { score, count: n, bestRatio, okRatio, hasPoll: Boolean(poll && poll.votes >= 5), supported };
    }
  });

  return best;
}

/** プレイ時間（最大 20 点） */
function scoreTime(game, answer) {
  const [lo, hi] = targetTimeRange(answer);
  const gMin = game.minTime || game.playTime || 60;
  const gMax = game.maxTime || game.playTime || gMin;

  const overlap = Math.min(hi, gMax) - Math.max(lo, gMin);
  if (overlap >= 0) return { score: 20, fits: true, direction: null };

  // 希望からどれだけ外れているか（分）で減点
  const tooLong = gMin > hi;
  const gap = tooLong ? gMin - hi : lo - gMax;
  return { score: clamp(20 - gap / 2.5, 0, 20), fits: false, direction: tooLong ? 'longer' : 'shorter' };
}

/** ルールの重さ（最大 25 点）。初心者ほど軽さを強く要求する。 */
function scoreWeight(game, answer) {
  const { ideal, spread, ceiling } = targetWeight(answer);
  const w = game.weight;
  if (!w) return { score: 12, weight: null, penalty: 1 };

  let score = 25 * Math.exp(-(((w - ideal) / spread) ** 2));
  if (w > ceiling) score *= 0.35; // 明らかに重すぎるものは大きく落とす
  if (w < ideal - spread * 1.6) score *= 0.8; // 物足りない側は軽めの減点

  // 重すぎる作品は、評価の高さや人数の合致で総合点を稼げてしまわないように
  // 合計点そのものにも倍率をかける。
  let penalty = 1;
  if (w > ceiling + 1) penalty = 0.6;
  else if (w > ceiling) penalty = 0.75;

  return { score, weight: w, penalty };
}

/** 遊びたい雰囲気（最大 15 点） */
function scoreVibes(game, wanted, manualVibes) {
  if (!wanted || wanted.length === 0) return { score: 9, matched: [] };
  const tags = deriveVibes(game);
  (manualVibes || []).forEach((v) => tags.add(v));

  const matched = wanted.filter((v) => tags.has(v));
  const ratio = matched.length / wanted.length;
  return { score: 15 * (0.25 + 0.75 * ratio), matched };
}

/** 誰と遊ぶか（最大 10 点）。BGG の minage と人数レンジを使う。 */
function scoreAudience(game, who, manualAudience) {
  let score = 5;
  const age = game.minAge || 0;
  const max = game.maxPlayers || 99;
  const min = game.minPlayers || 1;

  if (who === 'family') {
    if (age && age <= 8) score = 10;
    else if (age <= 10) score = 8;
    else if (age <= 12) score = 5;
    else score = 2;
  } else if (who === 'couple') {
    score = min <= 2 && max >= 2 ? 9 : 2;
    if (game.families?.some((f) => /Two-Player|2 Players Only/i.test(f))) score = 10;
  } else if (who === 'work') {
    score = max >= 5 ? 8 : 4;
  } else if (who === 'friends') {
    score = 7;
  }

  if (manualAudience?.includes(who)) score = Math.min(10, score + 2);
  return { score };
}

/** 世間の評価（最大 10 点）。BGG の bayesaverage を 5.5〜8.3 で正規化。 */
function scoreQuality(game) {
  const b = game.bayes;
  if (!b) return { score: 4 };
  return { score: clamp(((b - 5.5) / (8.3 - 5.5)) * 10, 0, 10) };
}

/* ------------------------------------------------------------------ *
 * 説明文の生成
 * ------------------------------------------------------------------ */

const pct = (r) => `${Math.round(r * 100)}%`;

/** BGG の minplaytime / maxplaytime を「15〜30分」の形にする。 */
export function timeLabel(game) {
  const lo = game.minTime || game.playTime;
  const hi = game.maxTime || game.playTime;
  if (!lo && !hi) return '—';
  return lo && hi && lo !== hi ? `${lo}〜${hi}分` : `${hi || lo}分`;
}

function buildReasons(game, parts, answers) {
  const reasons = [];

  const p = parts.players;
  if (p.count && p.hasPoll && p.bestRatio >= 0.4) {
    // 「その人数がベスト」と投票した人が多数派のとき
    reasons.push({
      icon: '👥',
      text: `${p.count}人がベスト（BGG投票の${pct(p.bestRatio)}が「ベスト」と回答）`,
      strong: true,
    });
  } else if (p.count && p.hasPoll && p.okRatio >= 0.6) {
    // ベストではないが「その人数でも遊べる」が多数派のとき
    reasons.push({
      icon: '👥',
      text: `${p.count}人でも遊べます（BGG投票の${pct(p.okRatio)}が「ベスト or 推奨」）`,
    });
  } else if (game.minPlayers && game.maxPlayers) {
    reasons.push({ icon: '👥', text: `${game.minPlayers}〜${game.maxPlayers}人で遊べます` });
  }

  if (parts.time.fits) {
    reasons.push({ icon: '⏱', text: `${timeLabel(game)}。希望した長さにぴったり` });
  }

  if (game.weight) {
    const w = game.weight.toFixed(1);
    let label = 'ふつうの重さ';
    if (game.weight < 1.6) label = 'とても軽い';
    else if (game.weight < 2.2) label = '軽め';
    else if (game.weight < 3.0) label = 'やや歯ごたえあり';
    else if (game.weight < 3.7) label = '重め';
    else label = 'かなり重い';
    reasons.push({ icon: '🎚', text: `ルールの重さ ${w}/5（${label}）`, strong: answers.exp === 'first' && game.weight < 2.0 });
  }

  if (parts.vibes.matched.length) {
    const labels = { party: 'わいわい系', think: '考える系', coop: '協力系', negotiation: '駆け引き系', theme: '世界観重視', puzzle: 'パズル系' };
    reasons.push({ icon: '✨', text: `${parts.vibes.matched.map((v) => labels[v] || v).join('・')}の要素あり` });
  }

  if (game.rank && game.rank <= 500) {
    reasons.push({ icon: '🏆', text: `BGG総合ランキング ${game.rank}位` });
  } else if (game.rating) {
    reasons.push({ icon: '⭐', text: `BGG評価 ${game.rating.toFixed(1)}（${(game.usersRated || 0).toLocaleString()}人）` });
  }

  if (answers.who === 'family' && game.minAge) {
    reasons.push({ icon: '🧒', text: `対象年齢 ${game.minAge}歳〜` });
  }

  return reasons;
}

/** 初心者向けの注意書き（良いことばかり書かない） */
function buildCaveats(game, parts, answers) {
  const caveats = [];
  if (answers.exp === 'first' && game.weight && game.weight >= 2.5) {
    caveats.push('最初の1回はルール説明に時間がかかります。経験者と一緒だと安心。');
  }
  if ((game.maxTime || game.playTime || 0) >= 120) {
    caveats.push('腰を据えて遊ぶタイプ。時間に余裕があるときに。');
  }
  if (game.minPlayers >= 3 && answers.players === '2') {
    caveats.push('2人では遊べません（最少3人）。');
  } else if (parts.players.hasPoll && parts.players.okRatio < 0.35 && parts.players.count) {
    caveats.push(`${parts.players.count}人でのプレイは、BGG の投票ではあまり勧められていません。`);
  }
  if (!parts.time.fits && answers.time !== 'any') {
    caveats.push(
      `実際のプレイ時間は ${timeLabel(game)}。希望より${parts.time.direction === 'longer' ? '長め' : '短め'}です。`,
    );
  }
  return caveats;
}

/* ------------------------------------------------------------------ *
 * 本体
 * ------------------------------------------------------------------ */

/**
 * @param {Array} games   BGG から取得したゲーム（catalog のメタが meta として付いている）
 * @param {Object} answers 診断の回答
 * @param {Object} [opts]  { excludeIds: Set<number>, mechanicBoost: Map<string, number> }
 */
export function recommend(games, answers, opts = {}) {
  const { excludeIds, mechanicBoost } = opts;

  const scored = games
    .filter((g) => !excludeIds || !excludeIds.has(g.id))
    .map((game) => {
      const meta = game.meta || {};
      const parts = {
        players: scorePlayers(game, answers.players),
        time: scoreTime(game, answers.time),
        weight: scoreWeight(game, answers.exp),
        vibes: scoreVibes(game, answers.vibes, meta.vibes),
        audience: scoreAudience(game, answers.who, meta.audience),
        quality: scoreQuality(game),
      };

      let total =
        parts.players.score +
        parts.time.score +
        parts.weight.score +
        parts.vibes.score +
        parts.audience.score +
        parts.quality.score;

      // BGG コレクション連携時: 好きなメカニクスに寄せる（最大 +8）
      let affinity = 0;
      if (mechanicBoost && mechanicBoost.size) {
        const hits = (game.mechanics || []).reduce((sum, m) => sum + (mechanicBoost.get(m) || 0), 0);
        affinity = clamp(hits, 0, 8);
        total += affinity;
      }

      total *= parts.weight.penalty ?? 1;

      return {
        game,
        meta,
        parts,
        affinity,
        score: clamp(Math.round((total / 110) * 100), 1, 99),
        reasons: buildReasons(game, parts, answers),
        caveats: buildCaveats(game, parts, answers),
      };
    });

  scored.sort((a, b) => b.score - a.score || (b.game.bayes || 0) - (a.game.bayes || 0));
  return scored;
}

/**
 * お気に入り（BGG コレクションで高評価をつけた作品）の thing データから、
 * 「好きなメカニクス」の重みを作る。
 * @param {Array} favoriteThings fetchThings で取得したゲームの配列
 */
export function buildMechanicBoost(favoriteThings) {
  const boost = new Map();
  if (!favoriteThings?.length) return boost;

  const weightPerHit = 8 / Math.max(3, favoriteThings.length);
  favoriteThings.forEach((g) => {
    (g.mechanics || []).forEach((m) => boost.set(m, (boost.get(m) || 0) + weightPerHit));
  });
  return boost;
}
