// 「検索と AI への表示」の設定(P9a)。LpSettings に足すキーの型・既定値・読み込み・入力の検査(純関数。DB・環境には触らない)。
// 仕様: spec/p9a-brief.md、design/design-spec-next-3-seo-sns-setup.md 6.5〜6.9
import { obj } from "./kit";

/** お店の種類(schema.org の型)。画面の選択肢は 6 つ */
export const SCHEMA_TYPES = ["HairSalon", "NailSalon", "BeautySalon", "Restaurant", "CafeOrCoffeeShop", "LocalBusiness"] as const;
export type SchemaType = (typeof SCHEMA_TYPES)[number];

export const SCHEMA_TYPE_LABELS: Record<SchemaType, string> = {
  HairSalon: "美容室・ヘアサロン",
  NailSalon: "ネイルサロン",
  BeautySalon: "エステ・まつげなど（美容）",
  Restaurant: "飲食店",
  CafeOrCoffeeShop: "カフェ・喫茶",
  LocalBusiness: "その他のお店（看板・サインなど）",
};

export const SEO_LIMITS = { siteName: 40, siteDescription: 120, verificationMin: 10, verificationMax: 120 } as const;

/** シェアしたときの画像の、サイトの設定に保存するときの置き場(自分のサイトの中のパスだけ。外のアドレスは受け付けない) */
export const SHARE_IMAGE_PATH = "/site-assets/share";
const SHARE_IMAGE_RE = /^\/site-assets\/share\/[A-Za-z0-9]{8,40}$/;
/** IndexNow のキー(サイトごとに自動で作る。公開してよい値)。8〜128 字の英数字とハイフンのうち、32 字の 16 進に決める */
export const INDEX_NOW_KEY_RE = /^[a-f0-9]{32}$/;

export type LpSeoSettings = {
  schemaType: SchemaType | ""; // 空 = 業種から決める(resolveSchemaType)
  siteName: string; // 空 = 店名
  siteDescription: string; // ページに説明が無いときに使う
  shareImage: string | null; // シェアしたときの画像(/site-assets/share/<版>)。null = 店名とキャッチコピーから自動
  shareImageWidth: number;
  shareImageHeight: number;
  indexable: boolean; // 検索サービスに載せる
  aiSearch: boolean; // AI 検索に表示する
  aiTraining: boolean; // AI の学習に使わせる
  googleVerification: string;
  bingVerification: string;
  indexNow: boolean; // 公開したときに Bing などへ知らせる
  indexNowKey: string; // IndexNow のキー(空 = まだ作っていない)
  llmsTxt: boolean; // AI 向けの案内ファイルを出す
};

/** 既定: 検索に載せる・AI 検索に出す・AI の学習はさせない・公開の知らせはオン・案内ファイルはオフ */
export const DEFAULT_SEO_SETTINGS: LpSeoSettings = {
  schemaType: "",
  siteName: "",
  siteDescription: "",
  shareImage: null,
  shareImageWidth: 0,
  shareImageHeight: 0,
  indexable: true,
  aiSearch: true,
  aiTraining: false,
  googleVerification: "",
  bingVerification: "",
  indexNow: true,
  indexNowKey: "",
  llmsTxt: false,
};

/**
 * 文字数は「文字単位」(Unicode のコードポイント)で数える。保存・読み直し・入力欄の上限をすべてこれでそろえる。
 * UTF-16 の slice や input の maxLength は、「𠮷」のような文字を 2 と数え、途中で切ると文字が壊れるので使わない
 */
export const charLength = (s: string): number => Array.from(s).length;
export const clipChars = (s: string, max: number): string => {
  const chars = Array.from(s);
  return chars.length > max ? chars.slice(0, max).join("") : s;
};

const rawText = (v: unknown): string => (typeof v === "string" ? v : "");
const oneLine = (v: unknown, max: number) => clipChars(clipChars(rawText(v), max * 4).replace(/[\r\n\t]+/g, " ").replace(/\s+/g, " ").trim(), max);
const multiLine = (v: unknown, max: number) => clipChars(clipChars(rawText(v), max * 4).replace(/\r\n?/g, "\n").trim(), max);
const dim = (v: unknown) => (typeof v === "number" && Number.isInteger(v) && v > 0 && v <= 20000 ? v : 0);

const VERIFICATION_RE = /^[A-Za-z0-9_-]{10,120}$/;

/**
 * 所有確認コードの入力を、保存する値にする。空は「使わない」(ok、code は空)。
 * `<meta name="…" content="…">` を丸ごと貼ったときは、content の値だけを取り出す。英数字と - _ の 10〜120 字でなければ ok: false
 */
export function parseVerificationCode(input: string): { ok: true; code: string } | { ok: false } {
  let s = input.trim();
  if (!s) return { ok: true, code: "" };
  if (s.includes("<") || s.includes(">")) {
    const m = /<meta\b[^>]*?\bcontent\s*=\s*(?:"([^"]*)"|'([^']*)')/i.exec(s);
    s = (m?.[1] ?? m?.[2] ?? "").trim();
  }
  return VERIFICATION_RE.test(s) ? { ok: true, code: s } : { ok: false };
}

/** 保存済みの値を読む(形が合わないものは、使わない) */
const verificationOf = (v: unknown): string => {
  const s = typeof v === "string" ? v.trim() : "";
  return VERIFICATION_RE.test(s) ? s : "";
};

/** 保存値から、検索と AI への表示の設定を読む。足したキーが無い古い保存値は、既定で埋める */
export function normalizeSeoSettings(v: unknown): LpSeoSettings {
  const o = obj(v);
  const image = typeof o.shareImage === "string" && SHARE_IMAGE_RE.test(o.shareImage) ? o.shareImage : null;
  const w = dim(o.shareImageWidth);
  const h = dim(o.shareImageHeight);
  return {
    schemaType: (SCHEMA_TYPES as readonly unknown[]).includes(o.schemaType) ? (o.schemaType as SchemaType) : "",
    siteName: oneLine(o.siteName, SEO_LIMITS.siteName),
    siteDescription: multiLine(o.siteDescription, SEO_LIMITS.siteDescription),
    shareImage: image,
    shareImageWidth: image ? w : 0,
    shareImageHeight: image ? h : 0,
    indexable: o.indexable !== false,
    aiSearch: o.aiSearch !== false,
    aiTraining: o.aiTraining === true,
    googleVerification: verificationOf(o.googleVerification),
    bingVerification: verificationOf(o.bingVerification),
    indexNow: o.indexNow !== false,
    indexNowKey: typeof o.indexNowKey === "string" && INDEX_NOW_KEY_RE.test(o.indexNowKey) ? o.indexNowKey : "",
    llmsTxt: o.llmsTxt === true,
  };
}

/**
 * お店の種類。選んでいればそれ。未設定のときは、業種(サイトの設定の「業種」の文字)から決める:
 * 美容・サロン系 → BeautySalon(美容室かネイルかは文字だけでは分からないので、間違いになりにくい型)、飲食系 → Restaurant、それ以外 → LocalBusiness
 */
export function resolveSchemaType(schemaType: SchemaType | "", businessKind: string): SchemaType {
  if (schemaType) return schemaType;
  const k = businessKind.trim();
  if (/美容|ヘア|サロン|ネイル|エステ|まつげ|まつ毛|アイラッシュ|理容|床屋|バーバー/.test(k)) return "BeautySalon";
  if (/飲食|レストラン|食堂|居酒屋|カフェ|喫茶|ラーメン|寿司|焼肉|ダイニング|ビストロ|イタリアン|フレンチ|和食|洋食|中華|うどん|ベーカリー|スイーツ/.test(k)) return "Restaurant";
  return "LocalBusiness";
}

/** 検索結果などに出すサイト名: 設定のサイト名 → 店名 */
export const siteNameOf = (seo: Pick<LpSeoSettings, "siteName">, shopName: string): string => seo.siteName.trim() || shopName.trim();

/** 検索に載せない設定のとき、いまは使われない項目(6・7・10) */
export const seoSwitchesDisabled = (seo: Pick<LpSeoSettings, "indexable">): boolean => !seo.indexable;
