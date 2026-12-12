// かんたん開設(P11a)の、画面にも DB にも触らない純関数。
//   目印   = 下書きの中の { setup: { v: 1 } }(AI で作ったときは、出どころの印 ai も入る。core/setup-ai.ts)。かんたん開設の途中のページにだけ付く(core/doc.ts の normalizeLpDoc は知らないキーを捨てるので、
//            編集画面・詳細画面の保存と公開では必ず外れる)。公開した中身・公開 HTML には入らない
//   写真   = 見本の「最初のギャラリー」の写真だけを足す・外す

import type { LpDoc, LpSection } from "./doc";
import { LP_LIST_MAX } from "./kit";
import type { SetupAiMark } from "./setup-ai";

/** 手順 2 で足せる写真の数の上限(ギャラリーの上限 LP_LIST_MAX.gallery とのうち、小さいほう) */
export const SETUP_PHOTO_MAX = 20;
/** 名前を店名から決められないときの名前 */
export const SETUP_FALLBACK_TITLE = "トップページ";
/** 名前の長さの上限(createLp と同じ) */
export const SETUP_TITLE_MAX = 60;

/** 道のりの 3 つの手順(実際にある手順だけ) */
export const SETUP_STEPS = [
  { n: 1, label: "種類と雰囲気" },
  { n: 2, label: "材料を集める" },
  { n: 3, label: "下書きを確かめる" },
] as const;

/** AI を使う道のりの 4 つの手順(手順 3「下書きを作る」は待つ画面で、手順 2 の画面の中の状態。URL は無い。「下書きを確かめる」の URL は ?step=3 のまま) */
export const SETUP_STEPS_AI = [
  { n: 1, label: "種類と雰囲気" },
  { n: 2, label: "材料を集める" },
  { n: 3, label: "下書きを作る" },
  { n: 4, label: "下書きを確かめる" },
] as const;

/** ?step= の読み方。2 か 3 だけを受け取り、それ以外(無い・壊れている・1)は 2 */
export function parseSetupStep(v: string | string[] | undefined): 2 | 3 {
  return v === "3" ? 3 : 2;
}

/** 店名から、ページの名前を決める(前後の空白を除き 60 文字まで。空なら「トップページ」) */
export function setupTitle(shopName: string | null | undefined): string {
  const t = (shopName ?? "").trim();
  return t ? [...t].slice(0, SETUP_TITLE_MAX).join("") : SETUP_FALLBACK_TITLE;
}

/** 名前が重なったときの次の名前(「ABC」→「ABC 2」…。60 文字に収める) */
export function setupTitleRetry(base: string, n: number): string {
  const suffix = ` ${n}`;
  return [...base].slice(0, SETUP_TITLE_MAX - suffix.length).join("") + suffix;
}

// ---- 目印 ----

/** 目印の付いた、保存前の下書きの形(LpDoc は目印を持たない。保存の直前にだけ付ける) */
export type LpDocWithSetup = LpDoc & { setup: { v: 1; ai?: SetupAiMark } };

/** 保存してある生の下書きに、かんたん開設の目印があるか */
export function hasSetupMarker(raw: unknown): boolean {
  if (!raw || typeof raw !== "object" || Array.isArray(raw)) return false;
  const s = (raw as { setup?: unknown }).setup;
  return Boolean(s && typeof s === "object" && !Array.isArray(s) && (s as { v?: unknown }).v === 1);
}

/** 目印を付けた下書き(保存する直前の形)。ai = AI で作った下書きの「出どころの印」(P11b。サーバーが検査のあとで作ったものだけ) */
export function withSetupMarker(doc: LpDoc, ai?: SetupAiMark | null): LpDocWithSetup {
  return { ...doc, setup: ai ? { v: 1, ai } : { v: 1 } };
}

/** 保存してある生の下書きから、生の目印(setup)を取り出す。無ければ undefined */
export function rawSetup(raw: unknown): unknown {
  return raw && typeof raw === "object" && !Array.isArray(raw) ? (raw as { setup?: unknown }).setup : undefined;
}

// ---- 店舗情報 ----

/**
 * その下書きで、店舗情報のどれが、ページのどこかに出るか。
 *   店名・住所・電話: ページの下の連絡先(フッター)に、どの見本でも出る
 *   営業時間・定休日: 「基本情報」(shopRows)・「アクセス」(showHours)・ヘッダーの営業時間のどれかが出ているときだけ
 * 非表示のセクションは数えない
 */
export function shopFieldsShown(doc: LpDoc): { name: true; address: true; phone: true; hours: boolean } {
  const visible = doc.sections.filter((s) => !s.hidden);
  const inSection = visible.some((s) => (s.type === "info" && s.props.shopRows) || (s.type === "access" && s.props.showHours));
  const inHeader = doc.header.enabled && doc.header.hours;
  return { name: true, address: true, phone: true, hours: inSection || inHeader };
}

// ---- 写真(最初のギャラリー) ----

type GallerySection = Extract<LpSection, { type: "gallery" }>;

/** 写真を足せる場所(表示している最初のギャラリー)。無ければ null */
export function firstGallery(doc: LpDoc): GallerySection | null {
  return (doc.sections.find((s) => s.type === "gallery" && !s.hidden) as GallerySection | undefined) ?? null;
}

/** 手順 2 で足せる写真の数の上限 */
export const setupPhotoCap = (): number => Math.min(LP_LIST_MAX.gallery, SETUP_PHOTO_MAX);

/** 最初のギャラリーに入っている写真の URL */
export const galleryPhotos = (doc: LpDoc): string[] => firstGallery(doc)?.props.images.map((i) => i.src) ?? [];

function withGallery(doc: LpDoc, change: (images: GallerySection["props"]["images"]) => GallerySection["props"]["images"]): LpDoc {
  const g = firstGallery(doc);
  if (!g) return doc;
  return { ...doc, sections: doc.sections.map((s) => (s.id === g.id ? ({ ...g, props: { ...g.props, images: change(g.props.images) } } as LpSection) : s)) };
}

/** 写真を最初のギャラリーの後ろに足す(上限を超える分は足さない)。ギャラリーが無いときは何もしない */
export function addPhotos(doc: LpDoc, urls: readonly string[]): LpDoc {
  return withGallery(doc, (images) => {
    const room = Math.max(0, setupPhotoCap() - images.length);
    const have = new Set(images.map((i) => i.src));
    const add = urls.filter((u, i) => !have.has(u) && urls.indexOf(u) === i).slice(0, room);
    return [...images, ...add.map((src) => ({ src, caption: "", alt: "" }))];
  });
}

/** 写真を 1 枚外す(ギャラリーの並びから外すだけ。ファイルは消さない) */
export function removePhoto(doc: LpDoc, url: string): LpDoc {
  return withGallery(doc, (images) => images.filter((i) => i.src !== url));
}

/** 別の見本に作り直すとき、それまでの写真を、新しい下書きの最初のギャラリーへ移す。移せたか(ギャラリーがあるか)も返す */
export function carryPhotos(doc: LpDoc, urls: readonly string[]): { doc: LpDoc; carried: boolean } {
  if (urls.length === 0) return { doc, carried: true };
  if (!firstGallery(doc)) return { doc, carried: false };
  return { doc: addPhotos(doc, urls), carried: true };
}
