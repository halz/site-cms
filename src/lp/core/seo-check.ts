// 「検索での見つかりやすさ」のチェック(P9b。デザイン仕様 6.3 の 14 項目)。純関数: DB・通信・時刻・環境には触らない。
// 詳細画面のカード・編集画面のパネル・一覧の札・公開後の知らせは、すべてこの 1 つの結果を使う(数がずれない)。
// 画面に出す言葉は「検索での見つかりやすさ」。点数は付けない
import { type LpData, type LpDoc, type LpSection, type LpSectionType, lpMeta, sectionDef, sectionsWithHiddenButton } from "./doc";
import { gbpConfirmed, type GbpCheck } from "./seo-gbp";
import { type PhotoSpot } from "./seo-alt";
import { newsPhotos } from "@/lp/sections/core/news/def";
import { ogText } from "./seo-og";
import { ogCatchphrase, shopSameAs } from "./seo-page";
import { charLength, siteNameOf, type LpSeoSettings } from "./seo-settings";

/** チェックに使うサイトの設定(ブラウザへも渡すので、必要な分だけ。IndexNow のキーなどは入れない) */
export type SeoCheckSettings = Pick<LpSeoSettings, "siteName" | "siteDescription" | "shareImage" | "shareImageWidth" | "shareImageHeight" | "indexable" | "googleVerification" | "bingVerification">;

export const pickSeoSettings = (s: SeoCheckSettings): SeoCheckSettings => ({
  siteName: s.siteName,
  siteDescription: s.siteDescription,
  shareImage: s.shareImage,
  shareImageWidth: s.shareImageWidth,
  shareImageHeight: s.shareImageHeight,
  indexable: s.indexable,
  googleVerification: s.googleVerification,
  bingVerification: s.bingVerification,
});

export type SeoCheckId = "title" | "description" | "headline" | "alt" | "button" | "faq" | "nap" | "gbp" | "map" | "sns" | "index" | "share" | "register" | "domain";
export type SeoGroup = "page" | "shop" | "site";
export type SeoPriority = "high" | "recommend";

/**
 * 「直す」の行き先(デザイン仕様 6.4 の 5 種類 + 説明だけ)
 * - input: その場の入力(タイトル・説明)
 * - section: セクションを選んで「内容」の欄にフォーカス(path = 内容の中の場所。無ければセクションだけ選ぶ)
 * - add: セクションを追加する画面を開く
 * - settings: 設定の画面へ(to = 行き先 / anchor = 欄の id)
 * - gbp: 確認のダイアログ
 * - info: 説明を開くだけ(提供側の作業)
 */
export type SeoFix =
  | { kind: "input"; field: "title" | "description" }
  | { kind: "section"; sectionId: string; path: string | null }
  | { kind: "add"; type: LpSectionType }
  | { kind: "settings"; to: "shop" | "search" | "instagram"; anchor: string | null }
  | { kind: "gbp" }
  | { kind: "info" };

export type SeoItem = {
  id: SeoCheckId;
  group: SeoGroup;
  priority: SeoPriority;
  ok: boolean;
  /** 項目の名前(画面に出す) */
  label: string;
  /** 良いときは良い理由の短い説明 / 要改善のときは「最初に当てはまる 1 つだけ」の理由 */
  reason: string;
  /** 要改善のときの「直す」の行き先(良いときは null) */
  fix: SeoFix | null;
};

export type SeoCheckInput = {
  doc: LpDoc;
  /** ページの名前(タイトルが空のときの自動のタイトルに使う) */
  pageTitle: string;
  /** お店のデータ。ボタンの行き先・SNS・今日の日付(お知らせの写真)に使う */
  data: Pick<LpData, "shop" | "booking" | "instagram" | "contacts" | "map" | "today">;
  seo: SeoCheckSettings;
  gbpCheck: GbpCheck | null;
  /** 同じサイトの、ほかの公開中のページの実際のタイトル(重複の判定) */
  otherTitles: readonly string[];
  /** ほかの公開中のページに、アクセス・Google マップ・対応エリアのセクションがあるか */
  otherPagesHavePlace: boolean;
  /** 提供側(Godmode)の人にだけ出す項目(お店専用のドメイン)を含めるか */
  includeProvider: boolean;
  /** 独自ドメイン(環境変数 LP_HOST)が設定されているか */
  lpHostSet: boolean;
};

/** doc 以外の入力(ページごとに、サーバーが用意する。編集画面のブラウザへも渡す) */
export type SeoContext = Omit<SeoCheckInput, "doc">;

export const TITLE_GOOD = { min: 10, max: 40, hardMax: 70 } as const;
export const DESC_GOOD = { min: 50, max: 140, hardMax: 200 } as const;
export const FAQ_GOOD_MIN = 3;
export const SHARE_MIN = { width: 600, height: 315 } as const;

const LABELS: Record<SeoCheckId, string> = {
  title: "検索結果に出すタイトル",
  description: "検索結果に出す説明",
  headline: "ページの大見出し",
  alt: "写真の説明",
  button: "ボタンが表示される",
  faq: "よくある質問",
  nap: "店名・住所・電話",
  gbp: "Google ビジネスプロフィールと同じ表記か",
  map: "アクセスと地図",
  sns: "SNS のアカウント",
  index: "検索に載せる設定",
  share: "シェアしたときの画像",
  register: "検索サービスへの登録",
  domain: "お店専用のドメイン",
};

const GROUPS: Record<SeoCheckId, SeoGroup> = { title: "page", description: "page", headline: "page", alt: "page", button: "page", faq: "page", nap: "shop", gbp: "shop", map: "shop", sns: "shop", index: "site", share: "site", register: "site", domain: "site" };
const PRIORITY: Record<SeoCheckId, SeoPriority> = { title: "high", description: "high", headline: "recommend", alt: "high", button: "high", faq: "recommend", nap: "high", gbp: "high", map: "recommend", sns: "recommend", index: "high", share: "recommend", register: "recommend", domain: "recommend" };

/** 並び(6.3 の表の順) */
export const SEO_CHECK_ORDER: readonly SeoCheckId[] = ["title", "description", "headline", "alt", "button", "faq", "nap", "gbp", "map", "sns", "index", "share", "register", "domain"];

/** 表示される(隠していない)セクション */
const visible = (doc: LpDoc): LpSection[] => doc.sections.filter((s) => !s.hidden);

/** 表示中のセクションの「中身の写真」(写真の説明の数え方・出力と同じ関数 = 定義の photos を使う) */
export function pagePhotos(doc: LpDoc, today: string): { section: LpSection; spots: PhotoSpot[] }[] {
  return visible(doc).map((section) => {
    const def = sectionDef(section.type);
    const spots = section.type === "news" ? newsPhotos(section.props as never, section.variant, today) : (def.photos?.(section.props, section.variant) ?? []);
    return { section, spots };
  });
}

const PLACE_TYPES: readonly LpSectionType[] = ["access", "map", "area"];
/** アクセス・地図・対応エリアのセクションが表示されているか(ほかのページの判定にも使う) */
export const hasPlaceSection = (doc: LpDoc): boolean => visible(doc).some((s) => PLACE_TYPES.includes(s.type));

function checkTitle(i: SeoCheckInput): { ok: boolean; reason: string } {
  const title = lpMeta(i.doc, i.pageTitle, i.data.shop.name).title.trim();
  const n = charLength(title);
  const shop = i.data.shop.name.trim();
  if (shop && !title.includes(shop)) return { ok: false, reason: "お店の名前が入っていません。お店の名前を入れると、検索結果で見つけてもらいやすくなります。" };
  if (n > TITLE_GOOD.max) return { ok: false, reason: `長いと、検索結果で途中が省略されます(いま ${n} 文字・目安は ${TITLE_GOOD.max} 文字まで)。` };
  if (n < TITLE_GOOD.min) return { ok: false, reason: `短すぎます(いま ${n} 文字)。何のお店のページか分かる言葉を足します。` };
  if (i.otherTitles.some((t) => t.trim() === title)) return { ok: false, reason: "ほかのページと同じタイトルです。ページごとに変えます。" };
  return { ok: true, reason: `${n} 文字で、お店の名前も入っています。` };
}

function checkDescription(i: SeoCheckInput): { ok: boolean; reason: string; priority: SeoPriority } {
  const own = i.doc.meta.description.trim();
  const n = charLength(own);
  if (!own) {
    const auto = lpMeta(i.doc, i.pageTitle, i.data.shop.name).description;
    if (auto) return { ok: false, priority: "recommend", reason: "いまは、ページの先頭の文章をそのまま説明に使っています。このページに合わせた説明を書くと、内容が伝わりやすくなります。" };
    if (i.seo.siteDescription.trim()) return { ok: false, priority: "recommend", reason: "いまは、サイト全体の説明をそのまま使っています。このページに合わせた説明を書くと、内容が伝わりやすくなります。" };
    return { ok: false, priority: "high", reason: "説明がありません。検索結果に出る 1〜2 文の説明を書きます。" };
  }
  if (n < DESC_GOOD.min || n > DESC_GOOD.max) return { ok: false, priority: "recommend", reason: `${n} 文字です。${DESC_GOOD.min}〜${DESC_GOOD.max} 文字がちょうどよい長さです(長いと途中で省略されます)。` };
  return { ok: true, priority: "recommend", reason: `${n} 文字で、ちょうどよい長さです。` };
}

function checkHeadline(i: SeoCheckInput): { ok: boolean; reason: string; fix: SeoFix | null } {
  const heroes = visible(i.doc).filter((s) => s.type === "hero");
  if (heroes.length === 0) return { ok: false, reason: "ページの先頭の大きな見出し(メインビジュアル)がありません。何のお店かが一言で分かる見出しを置きます。", fix: { kind: "add", type: "hero" } };
  if (heroes.length >= 2) return { ok: false, reason: `メインビジュアルが ${heroes.length} つあります。大きな見出しは 1 ページに 1 つにします。`, fix: { kind: "section", sectionId: heroes[1].id, path: null } };
  const title = (heroes[0].props as { title?: unknown }).title;
  if (typeof title !== "string" || !title.trim()) return { ok: false, reason: "ページの先頭の大きな見出し(キャッチコピー)が空です。何のお店かが一言で分かる文を入れます。", fix: { kind: "section", sectionId: heroes[0].id, path: "title" } };
  return { ok: true, reason: "ページの先頭に、大きな見出しがあります。", fix: null };
}

/** 写真の説明がない写真の数と、最初の場所 */
export function missingAlt(doc: LpDoc, today: string): { count: number; first: { sectionId: string; path: string } | null } {
  let count = 0;
  let first: { sectionId: string; path: string } | null = null;
  for (const { section, spots } of pagePhotos(doc, today)) {
    for (const sp of spots) {
      if (sp.alt) continue;
      count++;
      first ??= { sectionId: section.id, path: sp.altPath };
    }
  }
  return { count, first };
}

const BUTTON_CAUSE: Record<string, string> = {
  booking: "予約ボタンの行き先も、お店の電話番号も未設定のためです。",
  tel: "予約ボタンの行き先も、お店の電話番号も未設定のためです。",
  url: "ボタンの行き先(URL)が正しくないためです。",
  instagram: "Instagram のアカウントが未設定のためです。",
  map: "Google マップの情報が未設定のためです。",
};

function checkButton(i: SeoCheckInput): { ok: boolean; reason: string; fix: SeoFix | null } {
  const hidden = sectionsWithHiddenButton(i.doc, i.data);
  if (!hidden.length) return { ok: true, reason: "ボタンはすべて表示されます。", fix: null };
  const first = hidden[0];
  const kind = (first.props as { button: { kind: string } }).button.kind;
  const names = [...new Set(hidden.map((s) => sectionDef(s.type).label))].slice(0, 3).join("・");
  const reason = `${names}のボタンが表示されません。${BUTTON_CAUSE[kind] ?? BUTTON_CAUSE.url}`;
  const fix: SeoFix = kind === "booking" || kind === "tel" ? { kind: "settings", to: "shop", anchor: "shopPhone" } : kind === "instagram" ? { kind: "settings", to: "instagram", anchor: "instagram" } : { kind: "section", sectionId: first.id, path: null };
  return { ok: false, reason, fix };
}

const filledFaq = (s: LpSection): number => (s.type === "faq" ? (s.props as { items: { q: string; a: string }[] }).items.filter((x) => x.q.trim() && x.a.trim()).length : 0);

function checkFaq(i: SeoCheckInput): { ok: boolean; reason: string; fix: SeoFix | null } {
  const sections = visible(i.doc).filter((s) => s.type === "faq");
  const n = sections.reduce((a, s) => a + filledFaq(s), 0);
  if (n >= FAQ_GOOD_MIN) return { ok: true, reason: `${n} 件の質問があります。`, fix: null };
  if (!sections.length || n === 0) return { ok: false, reason: "よくある質問がありません。お客様が迷うことに先に答えられます。", fix: sections.length ? { kind: "section", sectionId: sections[0].id, path: null } : { kind: "add", type: "faq" } };
  return { ok: false, reason: `${n} 件だけです。${FAQ_GOOD_MIN} 件以上あると安心です。`, fix: { kind: "section", sectionId: sections[0].id, path: null } };
}

function checkNap(i: SeoCheckInput): { ok: boolean; reason: string; fix: SeoFix | null } {
  const s = i.data.shop;
  const missing: { label: string; anchor: string }[] = [];
  if (!s.name.trim()) missing.push({ label: "店名", anchor: "shopName" });
  if (!s.address.trim()) missing.push({ label: "住所", anchor: "shopAddress" });
  if (!s.phone.trim()) missing.push({ label: "電話番号", anchor: "shopPhone" });
  if (!missing.length) return { ok: true, reason: "店名・住所・電話番号が入っています。", fix: null };
  return { ok: false, reason: `${missing.map((m) => m.label).join("・")}が入っていません。入っていないと、ページの下の連絡先も出ません。`, fix: { kind: "settings", to: "shop", anchor: missing[0].anchor } };
}

function checkGbp(i: SeoCheckInput): { ok: boolean; reason: string; fix: SeoFix | null } {
  const st = gbpConfirmed(i.gbpCheck, i.data.shop);
  if (st === "ok") return { ok: true, reason: i.gbpCheck?.none ? "Google ビジネスプロフィールは使っていません。" : "Google ビジネスプロフィールと同じ表記だと確かめました。", fix: null };
  const reason = st === "changed" ? "店舗情報が変わりました。Google ビジネスプロフィールと同じか、もう一度確かめます。" : "まだ確かめていません。店名・住所・電話が、Google ビジネスプロフィールと同じかどうかを確かめます。";
  return { ok: false, reason, fix: { kind: "gbp" } };
}

function checkShare(i: SeoCheckInput): { ok: boolean; reason: string } {
  const { shareImage, shareImageWidth: w, shareImageHeight: h } = i.seo;
  if (shareImage) {
    if (w > 0 && h > 0 && (w < SHARE_MIN.width || h < SHARE_MIN.height)) return { ok: false, reason: `設定した画像が小さい(${w}×${h})ため、シェアしたとき小さく表示されます。1200×630 の横長がおすすめです。` };
    return { ok: true, reason: "シェアしたときの画像を設定しています。" };
  }
  const name = siteNameOf(i.seo, i.data.shop.name);
  if (name && ogText(name, ogCatchphrase(i.doc, i.seo.siteDescription)) === null) return { ok: false, reason: "お店の名前に使われている文字の関係で、シェアしたときの画像を自動で作れません。画像を選んでください。" };
  return { ok: true, reason: "店名とキャッチコピーから、自動で作ります。" };
}

/** 14 項目を計算する(提供側の項目は includeProvider のときだけ入る)。並びは 6.3 の表の順 */
export function seoCheck(i: SeoCheckInput): SeoItem[] {
  const mk = (id: SeoCheckId, r: { ok: boolean; reason: string; fix?: SeoFix | null; priority?: SeoPriority }): SeoItem => ({
    id,
    group: GROUPS[id],
    priority: r.priority ?? PRIORITY[id],
    ok: r.ok,
    label: LABELS[id],
    reason: r.reason,
    fix: r.ok ? null : (r.fix ?? null),
  });
  const title = checkTitle(i);
  const desc = checkDescription(i);
  const head = checkHeadline(i);
  const alt = missingAlt(i.doc, i.data.today);
  const hasPhotos = pagePhotos(i.doc, i.data.today).some((x) => x.spots.length);
  const place = hasPlaceSection(i.doc) || i.otherPagesHavePlace;
  const registered = Boolean(i.seo.googleVerification.trim() || i.seo.bingVerification.trim());
  const items: SeoItem[] = [
    mk("title", { ...title, fix: { kind: "input", field: "title" } }),
    mk("description", { ...desc, fix: { kind: "input", field: "description" } }),
    mk("headline", head),
    mk("alt", {
      ok: alt.count === 0,
      reason: alt.count === 0 ? (hasPhotos ? "表示中の写真すべてに、説明があります。" : "説明が必要な写真はありません。") : `${alt.count} 枚の写真に説明がありません。目の見えない方や、写真が表示されないときのために、短い説明(30 文字ほど)を入れます。`,
      fix: alt.first ? { kind: "section", sectionId: alt.first.sectionId, path: alt.first.path } : null,
    }),
    mk("button", checkButton(i)),
    mk("faq", checkFaq(i)),
    mk("nap", checkNap(i)),
    mk("gbp", checkGbp(i)),
    mk("map", { ok: place, reason: place ? "お店の場所が分かるセクションがあります。" : "お店の場所が分かるセクションがありません。アクセスや地図を載せます。", fix: { kind: "add", type: "access" } }),
    mk("sns", { ok: shopSameAs(i.data).length > 0, reason: shopSameAs(i.data).length > 0 ? "Instagram のアカウントが登録されています。" : "Instagram のアカウントが登録されていません。登録すると、ページの下や、検索への情報にも使われます。", fix: { kind: "settings", to: "instagram", anchor: "instagram" } }),
    mk("index", { ok: i.seo.indexable, reason: i.seo.indexable ? "検索サービスに載せる設定です。" : "検索に載せない設定になっています。オフの間、検索にお店のページが出ません。", fix: { kind: "settings", to: "search", anchor: "indexable" } }),
    mk("share", { ...checkShare(i), fix: { kind: "settings", to: "search", anchor: "shareImage" } }),
    mk("register", { ok: registered, reason: registered ? "所有確認コードが入っています(登録の完了は、各サービスの画面で確認します)。" : "Google と Bing に、サイトの持ち主であることを知らせると、検索での表示の様子を無料で確認できます。", fix: { kind: "settings", to: "search", anchor: "googleVerification" } }),
  ];
  if (i.includeProvider) items.push(mk("domain", { ok: i.lpHostSet, reason: i.lpHostSet ? "お店専用のドメインが設定されています。" : "お店専用のドメインがまだ設定されていません。いまのアドレスのままでも公開できます。ドメインが決まったら設定します(提供側の作業)。", fix: { kind: "info" } }));
  return items;
}

/** 「優先 → おすすめ」の順に並べた、要改善の項目(同じ区分の中は表の順) */
export function seoOpenItems(items: readonly SeoItem[]): SeoItem[] {
  const open = items.filter((x) => !x.ok);
  return [...open.filter((x) => x.priority === "high"), ...open.filter((x) => x.priority === "recommend")];
}

/** まとめ: open = 要改善の数(優先 + おすすめ。4 か所の「あと N 件」「要改善 N」は、すべてこの数) */
export function seoSummary(items: readonly SeoItem[]): { open: number; good: number; high: number; recommend: number } {
  const open = items.filter((x) => !x.ok);
  return { open: open.length, good: items.length - open.length, high: open.filter((x) => x.priority === "high").length, recommend: open.filter((x) => x.priority === "recommend").length };
}
