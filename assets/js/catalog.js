/**
 * catalog.js — 推薦候補になるボードゲームの一覧。
 *
 * ここに持つのは「タイトル・日本語名・ひとこと・BGG id の候補」だけ。
 * 人数 / 時間 / 重さ / 評価 / カテゴリ / メカニクスといった数値は
 * すべて実行時に BGG XML API2 から取得する（このファイルには一切書かない）。
 *
 * id が null のものは実行時に BGG の完全一致検索で解決する。
 * id が入っていても、取得したタイトルが一致しなければ検索でやり直すため、
 * 誤った id が混ざっていても表示が壊れることはない。
 */

/**
 * vibes: 手動のヒント（BGG のカテゴリ/メカニクスからも自動抽出するので、あくまで補助）
 *   party        わいわい盛り上がる
 *   think        じっくり考える
 *   coop         みんなで協力する
 *   negotiation  交渉・駆け引き・騙し合い
 *   theme        世界観に浸る
 *   puzzle       パズル・箱庭づくり
 * audience: family / friends / couple / work
 */
export const CATALOG = [
  // --- わいわい系 ---------------------------------------------------
  { name: 'Codenames', ja: 'コードネーム', id: 178900, vibes: ['party'], audience: ['friends', 'work', 'family'], note: '2つの単語をつなぐヒントを1語だけ。大人数の鉄板。' },
  { name: 'Just One', ja: 'ジャストワン', id: 254640, vibes: ['party', 'coop'], audience: ['friends', 'work', 'family'], note: 'かぶったヒントは消える協力ワードゲーム。説明1分。' },
  { name: 'Dixit', ja: 'ディクシット', id: 39856, vibes: ['party', 'theme'], audience: ['family', 'friends'], note: '幻想的な絵に言葉をつける、感性で遊ぶゲーム。' },
  { name: 'The Resistance: Avalon', ja: 'レジスタンス:アヴァロン', id: 128882, vibes: ['party', 'negotiation'], audience: ['friends', 'work'], note: '正体隠匿の名作。議論が好きな人向け。' },
  { name: 'Skull', ja: 'スカル', id: 92415, vibes: ['party', 'negotiation'], audience: ['friends'], note: 'コインを裏返すだけのシンプルなハッタリ勝負。' },
  { name: 'Coup', ja: 'クー', id: null, vibes: ['party', 'negotiation'], audience: ['friends', 'work'], note: '嘘を見抜く5分の心理戦。' },
  { name: 'Wavelength', ja: 'ウェーブレングス', id: null, vibes: ['party'], audience: ['friends', 'work'], note: '「熱い⇔冷たい」の感覚をチームで当てる。' },
  { name: 'Decrypto', ja: 'ディクリプト', id: null, vibes: ['party', 'think'], audience: ['friends', 'work'], note: '暗号を伝えつつ相手には悟らせない、チーム戦。' },
  { name: 'So Clover!', ja: 'ソー・クローバー!', id: null, vibes: ['party', 'coop'], audience: ['friends', 'family'], note: '全員で答え合わせをする、優しい協力ワードゲーム。' },
  { name: 'Telestrations', ja: 'テレストレーション', id: null, vibes: ['party'], audience: ['friends', 'family'], note: '伝言お絵かき。絵が下手なほど盛り上がる。' },
  { name: 'Cockroach Poker', ja: 'ごきぶりポーカー', id: null, vibes: ['party', 'negotiation'], audience: ['family', 'friends'], note: '「これはゴキブリだよ」嘘つき合戦。' },
  { name: "Time's Up!", ja: 'タイムズアップ!', id: null, vibes: ['party'], audience: ['friends'], note: '同じお題を3ラウンド、伝え方を変えて当てる。' },
  { name: 'Concept', ja: 'コンセプト', id: null, vibes: ['party'], audience: ['family', 'friends'], note: 'アイコンだけでお題を伝える。言葉いらず。' },
  { name: 'Camel Up', ja: 'キャメルアップ', id: null, vibes: ['party'], audience: ['family', 'friends'], note: 'ラクダレースに賭ける、めちゃくちゃな展開が楽しい。' },
  { name: 'King of Tokyo', ja: 'キング・オブ・トーキョー', id: 70323, vibes: ['party', 'theme'], audience: ['family', 'friends'], note: '怪獣になってダイスを振る。子どもにも人気。' },

  // --- 軽い定番（ゲートウェイ） -------------------------------------
  { name: 'Sushi Go!', ja: 'スシゴー!', id: 133473, vibes: ['puzzle'], audience: ['family', 'couple'], note: '回転寿司みたいに手札を回すカードゲーム。' },
  { name: 'Love Letter', ja: 'ラブレター', id: 129622, vibes: ['party', 'negotiation'], audience: ['couple', 'friends'], note: 'カード16枚だけの推理と運。' },
  { name: 'Kingdomino', ja: 'キングドミノ', id: 204583, vibes: ['puzzle'], audience: ['family', 'couple'], note: 'ドミノを並べて王国づくり。15分で終わる名作。' },
  { name: 'Azul', ja: 'アズール', id: 230802, vibes: ['puzzle'], audience: ['family', 'couple', 'friends'], note: 'タイルが綺麗。取る順番を考えるだけで奥深い。' },
  { name: 'Patchwork', ja: 'パッチワーク', id: 163412, vibes: ['puzzle'], audience: ['couple'], note: '2人専用。テトリスみたいにキルトを埋める。' },
  { name: 'Splendor', ja: '宝石の煌き', id: 148228, vibes: ['think'], audience: ['family', 'friends', 'couple'], note: 'チップを集めてカードを買う。拡大再生産の入門。' },
  { name: 'Ticket to Ride', ja: 'チケット・トゥ・ライド', id: 9209, vibes: ['think'], audience: ['family', 'friends'], note: '路線をつなぐ。ルール説明3分、誰とでも遊べる。' },
  { name: 'Ticket to Ride: Europe', ja: 'チケット・トゥ・ライド ヨーロッパ', id: 14996, vibes: ['think'], audience: ['family', 'friends'], note: '無印より少し戦略的。最初の1つならこちらも。' },
  { name: 'Carcassonne', ja: 'カルカソンヌ', id: 822, vibes: ['puzzle'], audience: ['family', 'couple'], note: 'タイルをつなげて街や道をつくる、超定番。' },
  { name: 'CATAN', ja: 'カタン', id: 13, vibes: ['negotiation'], audience: ['family', 'friends'], note: '交渉ありの開拓ゲーム。ボドゲの代名詞。' },
  { name: 'Cascadia', ja: 'カスカディア', id: 295947, vibes: ['puzzle'], audience: ['family', 'couple'], note: '動物と地形を並べる、穏やかなパズル。' },
  { name: 'Calico', ja: 'キャリコ', id: null, vibes: ['puzzle'], audience: ['couple'], note: '猫が来るようにキルトを作る。じっくり悩める。' },
  { name: 'Jaipur', ja: 'ジャイプル', id: 54043, vibes: ['think'], audience: ['couple'], note: '2人用の商品売買。テンポが良い。' },
  { name: 'Lost Cities', ja: 'ロストシティ', id: 50, vibes: ['think'], audience: ['couple'], note: '2人用カードゲームの古典。行くか降りるか。' },
  { name: 'Hive', ja: 'ハイブ', id: 2655, vibes: ['puzzle'], audience: ['couple'], note: '盤なしの虫チェス。運の要素ゼロ。' },
  { name: 'Onitama', ja: 'オニタマ', id: 160477, vibes: ['puzzle'], audience: ['couple'], note: '毎回動きが変わる小さな将棋。' },
  { name: 'Santorini', ja: 'サントリーニ', id: 194655, vibes: ['puzzle'], audience: ['couple', 'family'], note: '建物を積む立体アブストラクト。見た目も◎。' },
  { name: 'Machi Koro', ja: '街コロ', id: 143884, vibes: ['think'], audience: ['family'], note: 'ダイスを振って街を育てる。日本発の人気作。' },
  { name: 'The Quacks of Quedlinburg', ja: 'クアックサルバー', id: 244521, vibes: ['party', 'think'], audience: ['family', 'friends'], note: '鍋に材料を放り込む。バーストのドキドキ。' },
  { name: 'Sagrada', ja: 'サグラダ', id: 199561, vibes: ['puzzle'], audience: ['family', 'couple'], note: 'ダイスでステンドグラスを作る。とにかく綺麗。' },
  { name: 'Point Salad', ja: 'ポイントサラダ', id: null, vibes: ['puzzle'], audience: ['family'], note: '得点条件を自分で選ぶ、15分のドラフト。' },
  { name: 'Sea Salt & Paper', ja: 'シーソルト&ペーパー', id: null, vibes: ['think'], audience: ['couple', 'family'], note: '折り紙が美しい、勝負どころを選ぶカードゲーム。' },
  { name: 'L.L.A.M.A.', ja: 'ラマ', id: null, vibes: ['party'], audience: ['family'], note: '手札を早く減らすだけ。子どもと一緒に。' },
  { name: 'Nova Luna', ja: 'ノヴァルナ', id: null, vibes: ['puzzle'], audience: ['couple'], note: 'タイルを並べて条件を満たす、静かな良作。' },
  { name: 'Sky Team', ja: 'スカイチーム', id: null, vibes: ['coop', 'theme'], audience: ['couple'], note: '2人で旅客機を着陸させる。会話禁止の協力戦。' },
  { name: 'Heat: Pedal to the Metal', ja: 'ヒート', id: null, vibes: ['party', 'think'], audience: ['friends', 'family'], note: 'カーレース。手に汗握るのにルールは簡単。' },
  { name: 'The Crew: The Quest for Planet Nine', ja: 'ザ・クルー', id: 284083, vibes: ['coop', 'think'], audience: ['friends', 'family'], note: '協力型トリックテイキング。50話のキャンペーン付き。' },
  { name: 'Hanabi', ja: '花火', id: 98778, vibes: ['coop'], audience: ['family', 'friends'], note: '自分の手札が見えない協力ゲーム。' },
  { name: 'Cartographers', ja: 'カートグラファー', id: null, vibes: ['puzzle'], audience: ['family'], note: '紙に地形を書き込む。何人でも同時に遊べる。' },
  { name: 'Welcome To...', ja: 'ウェルカム・トゥ...', id: null, vibes: ['puzzle'], audience: ['family'], note: '数字を書き込んで街を作る紙ペンゲーム。' },

  // --- 協力ゲーム ---------------------------------------------------
  { name: 'Pandemic', ja: 'パンデミック', id: 30549, vibes: ['coop', 'theme'], audience: ['family', 'friends'], note: '世界を救う協力ゲームの定番。全員で勝つ。' },
  { name: 'Forbidden Island', ja: '禁断の島', id: null, vibes: ['coop'], audience: ['family'], note: 'パンデミックより軽い、沈む島からの脱出。' },
  { name: 'Mysterium', ja: 'ミステリウム', id: null, vibes: ['coop', 'theme'], audience: ['friends'], note: '幽霊が絵で伝える、雰囲気抜群の推理協力。' },
  { name: 'Paleo', ja: 'パレオ', id: null, vibes: ['coop', 'theme'], audience: ['friends', 'couple'], note: '原始時代を生き延びる。毎回展開が変わる。' },
  { name: 'Robinson Crusoe: Adventures on the Cursed Island', ja: 'ロビンソン・クルーソー', id: null, vibes: ['coop', 'theme'], audience: ['friends'], note: '無人島サバイバル。かなり難しい。' },
  { name: 'Pandemic Legacy: Season 1', ja: 'パンデミック レガシー シーズン1', id: 161936, vibes: ['coop', 'theme'], audience: ['friends', 'couple'], note: '同じメンバーで1年かけて遊ぶ、続き物の傑作。' },
  { name: 'Gloomhaven: Jaws of the Lion', ja: 'グルームヘイヴン 獅子のあぎと', id: 291457, vibes: ['coop', 'theme'], audience: ['friends'], note: 'チュートリアル付きのRPG風キャンペーン。' },
  { name: 'Spirit Island', ja: 'スピリット・アイランド', id: 162886, vibes: ['coop', 'think'], audience: ['friends'], note: '重量級の協力ゲーム。侵略者を島から追い返す。' },

  // --- 中量級 -------------------------------------------------------
  { name: '7 Wonders', ja: '世界の七不思議', id: 68448, vibes: ['think'], audience: ['friends', 'family'], note: '全員同時プレイなので大人数でも待たない。' },
  { name: '7 Wonders Duel', ja: '世界の七不思議 デュエル', id: 173346, vibes: ['think'], audience: ['couple'], note: '2人用に作り直された傑作。30分。' },
  { name: 'Dominion', ja: 'ドミニオン', id: 36218, vibes: ['think'], audience: ['friends', 'couple'], note: 'デッキ構築というジャンルを作った1作。' },
  { name: 'Stone Age', ja: 'ストーンエイジ', id: 34635, vibes: ['think'], audience: ['family', 'friends'], note: 'ワーカープレイスメントの入門にちょうどいい。' },
  { name: 'Everdell', ja: 'エバーデール', id: 199792, vibes: ['think', 'theme'], audience: ['couple', 'friends'], note: '森の動物たちの街づくり。コンポーネントが美しい。' },
  { name: 'Wingspan', ja: 'ウイングスパン', id: 266192, vibes: ['think', 'theme'], audience: ['couple', 'family'], note: '鳥をテーマにしたエンジンビルド。図鑑としても楽しい。' },
  { name: 'Lost Ruins of Arnak', ja: 'アーナックの失われし遺跡', id: 312484, vibes: ['think', 'theme'], audience: ['couple', 'friends'], note: '探検＋デッキ構築＋ワカプレの欲張りセット。' },
  { name: 'PARKS', ja: 'パークス', id: null, vibes: ['think', 'theme'], audience: ['couple', 'family'], note: 'アメリカの国立公園を巡る。アートが素晴らしい。' },
  { name: 'Clank!: A Deck-Building Adventure', ja: 'クランク!', id: 216132, vibes: ['think', 'theme'], audience: ['friends'], note: 'ドラゴンに気づかれる前にお宝を持って逃げる。' },
  { name: 'Res Arcana', ja: 'レス・アルカナ', id: 262712, vibes: ['think'], audience: ['couple'], note: '短時間で回る魔法のエンジンビルド。' },
  { name: 'The Castles of Burgundy', ja: 'ブルゴーニュの城', id: 84876, vibes: ['think', 'puzzle'], audience: ['couple', 'friends'], note: 'ダイスとタイルの中量級決定版。' },
  { name: 'Concordia', ja: 'コンコルディア', id: 124361, vibes: ['think'], audience: ['friends'], note: '運が少なく、繰り返し遊べる交易ゲーム。' },
  { name: 'Viticulture Essential Edition', ja: 'ヴィティカルチャー', id: 183394, vibes: ['think', 'theme'], audience: ['friends', 'couple'], note: 'ワイナリー経営。テーマとルールの噛み合いが良い。' },
  { name: 'Small World', ja: 'スモールワールド', id: 40692, vibes: ['theme', 'party'], audience: ['family', 'friends'], note: '種族を選んで領地を広げ、頃合いで衰退させる。' },
  { name: 'Power Grid', ja: '電力会社', id: 2651, vibes: ['think', 'negotiation'], audience: ['friends'], note: '発電所を競り落とす経済ゲームの名作。' },
  { name: 'Dune: Imperium', ja: 'デューン:インペリウム', id: 316554, vibes: ['think', 'theme'], audience: ['friends'], note: 'ワカプレ＋デッキ構築。原作を知らなくても面白い。' },

  // --- 重量級（いつか挑戦したい） -----------------------------------
  { name: 'Terraforming Mars', ja: 'テラフォーミング・マーズ', id: 167791, vibes: ['think', 'theme'], audience: ['friends'], note: '火星を人が住める星に変える。長いが夢中になる。' },
  { name: 'Scythe', ja: 'サイズ -大鎌戦役-', id: 169786, vibes: ['think', 'theme'], audience: ['friends'], note: '見た目は戦争、中身は効率化パズル。' },
  { name: 'Brass: Birmingham', ja: 'ブラス:バーミンガム', id: 224517, vibes: ['think'], audience: ['friends'], note: 'BGG 総合上位常連。産業革命の経済ゲーム。' },
  { name: 'Ark Nova', ja: 'アーク・ノヴァ', id: 342942, vibes: ['think', 'theme'], audience: ['friends'], note: '動物園経営。カードの組み合わせが無限。' },
  { name: 'Root', ja: 'ルート', id: 237182, vibes: ['theme', 'negotiation'], audience: ['friends'], note: '陣営ごとにルールが違う非対称ゲーム。' },
  { name: 'Puerto Rico', ja: 'プエルトリコ', id: 3076, vibes: ['think'], audience: ['friends'], note: '役割選択の古典。今でも色褪せない。' },
  { name: 'Agricola', ja: 'アグリコラ', id: 31260, vibes: ['think'], audience: ['friends'], note: '中世の農場経営。厳しいが達成感がある。' },
];

/** 体験タグの表示名 */
export const VIBE_LABELS = {
  party: 'わいわい盛り上がる',
  think: 'じっくり考える',
  coop: 'みんなで協力する',
  negotiation: '駆け引き・騙し合い',
  theme: '世界観に浸る',
  puzzle: 'パズル・箱庭づくり',
};

/**
 * BGG のカテゴリ / メカニクスから体験タグを自動抽出する。
 * カタログ側の手動 vibes とマージして使う。
 */
export function deriveVibes(game) {
  const cats = new Set(game.categories || []);
  const mechs = new Set(game.mechanics || []);
  const has = (set, ...names) => names.some((n) => set.has(n));
  const vibes = new Set();

  if (has(mechs, 'Cooperative Game', 'Communication Limits')) vibes.add('coop');

  if (
    has(cats, 'Party Game', 'Humor', 'Word Game', 'Trivia', 'Racing') ||
    has(mechs, 'Acting', 'Team-Based Game', 'Singing', 'Storytelling', 'Player Judge')
  ) {
    vibes.add('party');
  }

  if (
    has(cats, 'Negotiation', 'Bluffing', 'Spies/Secret Agents', 'Political', 'Mafia') ||
    has(mechs, 'Trading', 'Negotiation', 'Auction/Bidding', 'Betting and Bluffing', 'Hidden Roles', 'Take That')
  ) {
    vibes.add('negotiation');
  }

  if (
    has(cats, 'Abstract Strategy', 'Puzzle') ||
    has(mechs, 'Tile Placement', 'Pattern Building', 'Pattern Recognition', 'Grid Coverage', 'Polyomino', 'Square Grid', 'Paper-and-Pencil')
  ) {
    vibes.add('puzzle');
  }

  if (
    has(cats, 'Adventure', 'Fantasy', 'Science Fiction', 'Horror', 'Exploration', 'Miniatures', 'Fighting', 'Medieval', 'Animals', 'Environmental', 'Novel-based', 'Movies / TV / Radio theme') ||
    has(mechs, 'Legacy Game', 'Scenario / Mission / Campaign Game', 'Role Playing', 'Variable Player Powers', 'Narrative Choice / Paragraph')
  ) {
    vibes.add('theme');
  }

  if (
    has(cats, 'Economic', 'Civilization', 'City Building', 'Industry / Manufacturing', 'Farming', 'Transportation') ||
    has(mechs, 'Worker Placement', 'Engine Building', 'Deck, Bag, and Pool Building', 'Income', 'Network and Route Building', 'Tech Trees / Tech Tracks', 'Action Drafting')
  ) {
    vibes.add('think');
  }

  return vibes;
}
