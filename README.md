# 自己紹介サイト + ボドゲレコメンド

素人向けのボードゲームレコメンドアプリと、それを載せる自己紹介サイト。
ビルド不要の静的サイトなので、GitHub Pages にそのまま置けます。

```
index.html            自己紹介（トップ）
boardgame.html        ボドゲレコメンド ← 今回追加したページ
assets/css/style.css  共通スタイル（ライト/ダーク対応）
assets/js/site.js     ナビ・テーマ切り替え
assets/js/bgg.js      BGG XML API2 クライアント
assets/js/catalog.js  推薦候補のタイトル一覧
assets/js/recommend.js スコアリング
assets/js/boardgame.js 診断ページの UI
scripts/resolve-ids.mjs  BGG id を先に解決しておくスクリプト（任意）
data/ids.json         上のスクリプトの出力（無くても動く）
```

## ローカルで見る

ES Modules を使っているので `file://` では動きません。簡易サーバー経由で開いてください。

```bash
python3 -m http.server 8000
# → http://localhost:8000/
```

## BGG データの扱い

数値データはこのリポジトリに一切持っていません。**すべて実行時に
[BoardGameGeek XML API2](https://boardgamegeek.com/wiki/page/BGG_XML_API2) から取得します。**

| 使っている BGG のデータ | 用途 |
| --- | --- |
| `minplayers` / `maxplayers` | 遊べる人数 |
| `suggested_numplayers` 投票 | 「その人数がベスト / 推奨」の割合（人数スコアの中心） |
| `minplaytime` / `maxplaytime` / `playingtime` | プレイ時間の適合 |
| `averageweight` | ルールの重さ（1〜5）。初心者判定の要 |
| `average` / `bayesaverage` / `usersrated` | 評価と品質の事前分布 |
| `ranks` (Board Game Rank) | 総合ランキングの表示 |
| `boardgamecategory` / `boardgamemechanic` | 「どんな遊び味か」の推定 |
| `minage` | 家族向け判定 |
| `boardgamedesigner` / `description` / `image` | 詳細表示 |
| `hot?type=boardgame` | いま話題の作品（Hotness） |
| `collection?username=…&own=1&stats=1` | 所有ゲームの除外・好みの学習（任意機能） |

### CORS と取得経路

BGG は環境によって CORS ヘッダを返さないため、`assets/js/bgg.js` は

1. `boardgamegeek.com` へ直接
2. `api.allorigins.win` 経由
3. `corsproxy.io` 経由

の順に自動フォールバックします。成功した経路は `sessionStorage` に記憶し、
取得結果は `localStorage` に 7 日間キャッシュするので、2 回目以降の表示は即座です。
BGG が生成待ちで返す HTTP 202 も待って再試行します。

### タイトル → BGG id の解決

`catalog.js` にはタイトルと id 候補だけを書いています。実行時に

- 取得したゲームの正式名がカタログのタイトルと一致するか検証し、
- 一致しない / id が無いものは BGG のタイトル検索で引き直す

ので、id の書き間違いがあっても別のゲームが混ざることはありません。
解決結果はブラウザに保存され、次回以降は検索が走りません。

初回表示の検索をゼロにしたい場合は、**BGG に直接アクセスできる環境で**次を実行してください
（`data/ids.json` が更新され、全員の初回表示が速くなります）。

```bash
node scripts/resolve-ids.mjs
```

> 注意: CI やサンドボックス環境では `boardgamegeek.com` への外向き通信が
> 塞がれていることがあります。その場合はローカルの PC から実行してください。

## スコアリング

合計 110 点満点で計算し、100 点満点に正規化して「マッチ度」として表示します。

| 配点 | 使う BGG データ |
| --- | --- |
| 人数 30 | `suggested_numplayers` の Best / Recommended 比率 |
| 時間 20 | `minplaytime` / `maxplaytime` と希望時間の重なり |
| 重さ 25 | `averageweight`。「ほぼ初めて」は 1.5 前後が中心、2.6 超で大幅減点 |
| 雰囲気 15 | `boardgamecategory` / `boardgamemechanic` から遊び味を推定 |
| 相手 10 | `minage` と人数レンジ |
| 評価 10 | `bayesaverage` |

さらに、経験レベルに対して重すぎる作品は合計点に 0.75〜0.6 倍の補正をかけ、
評価の高さだけで上位に来ないようにしています。
「ルール説明に時間がかかる」「この人数は BGG では推奨されていない」といった
不利な情報も結果カードに表示します。

## カスタマイズ

- **プロフィール**: `index.html` の `TODO:` コメント箇所を書き換えてください。
- **候補ゲームの追加**: `assets/js/catalog.js` に
  `{ name: 'BGG での英語タイトル', ja: '日本語名', id: null, vibes: [...], audience: [...], note: '...' }`
  を足すだけです。`id` は `null` のままで構いません（実行時に検索されます）。
  人数・時間・重さなどは書く必要がありません（BGG から取ってきます）。

## クレジット

ボードゲームのデータは [BoardGameGeek](https://boardgamegeek.com) の XML API2 を利用しています。
各ページのフッターに `powered by BGG` を表示しています。
