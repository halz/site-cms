import "server-only";
import type { LpSectionType } from "./core/doc";
import { lpHost } from "./host/server";
import { listLpPages } from "./server/store";

// LP(将来の CMS)の外から使う入口(サーバー用)。
// アプリ側(ナビ・設定・Instagram / Google 連携など)は、LP の機能をここからだけ使う。
// LP の中のファイルを直接読まないことで、LP を別のアプリへ切り出すときに、直す場所がここだけになる(ESLint で確かめる)
export * from "./public-edge";
export { lpAccess, type LpAccess } from "./server/guards";
export { getLpSettings, lpHosts, saveLpSettings } from "./server/settings";
export { currentAdminOrigin, rememberAdminOrigin } from "./server/origin";
export { invalidateLpAfterRender, invalidateLpInAction, invalidateLpInRoute } from "./server/cache";
// MyCRM に知らせるページの一覧(名前・公開の状態だけ)
export { listLpPageBriefs, type LpPageBrief } from "./server/store";
// LP 全体の設定(業種・予約ボタンの行き先)のフォーム。「設定 → 店舗情報」の画面に出す
export { LpSiteSettingsForm } from "./editor/site-settings-form";
// 設定のカード「SNS・連絡先」(「サイトの設定」の下に出す)
export { LpSnsSettingsCard } from "./editor/sns-card";
// 「検索での見つかりやすさ」の「直す」で設定の画面へ来たときの、元の場所へ戻る札
export { LpFromBack } from "./editor/from-back";
// 「検索と AI への表示」の設定のフォームと、登録の案内。「設定 → 検索と AI への表示」の画面に出す
export { LpSearchRegistrationCard, LpSeoSettingsForm, type LpSeoFormValue } from "./editor/seo-settings-form";

/** AI への前提「日本の◯◯」(サイトの設定の業種から。口コミの返信の下書きなど、LP の外の AI でも同じ前提を使う) */
export const lpAiPersona = (): Promise<string> => lpHost.ai.persona();

/**
 * その種類のセクションを置いている LP(非表示のセクションは数えない)。
 * state: published = 公開中のページに出ている / draft = 下書きにだけある(公開すると出る)
 */
export type LpPageUse = { id: number; title: string; state: "published" | "draft" };
export const lpPagesUsingSection = (type: LpSectionType): Promise<LpPageUse[]> => lpPagesWith((s) => s.type === type);

/** Google の口コミを出す LP(「Google の口コミ」か、引用を選んだ「お客様の声」がある)。読み取り口 /site-data/reviews が、Google を呼んでよいかを決める */
export const lpPagesShowingGoogleReviews = (): Promise<LpPageUse[]> => lpPagesWith((s) => s.type === "reviews" || (s.type === "voices" && s.props?.source === "google"));

async function lpPagesWith(match: (s: { type: string; props?: { source?: unknown } }) => boolean): Promise<LpPageUse[]> {
  const has = (doc: { sections: { type: string; hidden: boolean; props?: object }[] } | null) => Boolean(doc?.sections.some((s) => !s.hidden && match(s)));
  const out: LpPageUse[] = [];
  for (const p of await listLpPages()) {
    if (has(p.published)) out.push({ id: p.id, title: p.title, state: "published" });
    else if (has(p.draft)) out.push({ id: p.id, title: p.title, state: "draft" });
  }
  return out;
}
