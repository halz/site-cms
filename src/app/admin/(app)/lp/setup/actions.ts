"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { lpHost } from "@/lp/host/server";
import { createSetupPage, getLpPage, listLpPages, saveSetupDraft, setLpHome } from "@/lp/server/store";
import { getLpSettings, saveLpSettings } from "@/lp/server/settings";
import { businessKindOf, buildTemplateDoc, getTemplate, mycrmHint, withMycrm } from "@/lp/templates";
import { availableSectionTypes, LP_ASSET_ID_RE, lpAssetUrl, type LpDoc } from "@/lp/core/doc";
import { gbpKey } from "@/lp/core/seo-gbp";
import { addPhotos, carryPhotos, galleryPhotos, removePhoto, setupTitle } from "@/lp/core/setup";
import { setupSlug } from "@/lp/core/slug";
import { invalidateLpInAction } from "@/lp/server/cache";
import { editDeniedReason, lpAccess } from "@/lp/server/guards";

// かんたん開設(P11a)のサーバーの操作。どれも、最初に「編集できる人か」を確かめ(外れていれば理由を返す)、
// ページの ID はサーバーで読み直して確かめ、さらに、保存してある下書きに「かんたん開設の目印」があるページだけを書き換える
// (目印の無いページは、ここからは書けない。store.ts の saveSetupDraft が SQL の条件でも見る)。AI は呼ばない。

export type SetupFormState = { error?: string } | null;
export type SetupSaveState = { ok: true; updatedAt: string; photos: string[] } | { error: string; conflict?: true };

const CONFLICT = "別の画面でこのページが変わっています。画面を読み込み直してください";
const NOT_SETUP = "このページは、かんたん開設の途中ではありません。編集画面で開いてください";
const MISSING = "このページは削除されています";
const FAILED = "ページを作れませんでした。もう一度試してください";

/** 管理画面と、お客様に見える公開ページ(キャッシュ)の両方を更新する(createLp と同じ) */
function refresh() {
  invalidateLpInAction();
  revalidatePath("/", "layout");
}

const text = (fd: FormData, name: string) => String(fd.get(name) ?? "").trim();
const idOf = (fd: FormData, name = "page") => {
  const n = Number(text(fd, name));
  return Number.isInteger(n) && n > 0 ? n : 0;
};

/** URL 名が重なって作れなかったときに、別の URL 名で作り直す回数の上限 */
const SLUG_TRIES = 5;

/**
 * 手順 1「次へ(材料を集める)」。見本から、目印つきの下書きを 1 ページ作り、手順 2 へ進む。
 * 名前 = 店舗情報の店名(前後の空白を除き 60 文字まで)。無ければ「トップページ」 / URL 名 = ホームが無ければ top、あれば page-{数+1}(使用済みなら番号を足す)
 * ホームにするのは、公開できる人で、ホームがまだ無いときだけ。サイトの「業種」も、公開できる人で、空のときだけ入れる(createLp と同じ)
 */
export async function startSetup(_: SetupFormState, fd: FormData): Promise<SetupFormState> {
  const access = await lpAccess();
  const denied = editDeniedReason(access);
  if (denied) return { error: denied };
  const template = getTemplate(text(fd, "template"));
  if (!template) return { error: "その見本は使えなくなりました。ほかのものを選んでください" };
  let id: number | null = null;
  let title = "";
  let slug = "";
  try {
    const data = await lpHost.data.load({ live: false });
    title = setupTitle(data.shop.name);
    const draft = buildTemplateDoc(withMycrm(template, mycrmHint(data)), undefined, availableSectionTypes((await lpHost.features()).sources));
    for (let i = 0; i < SLUG_TRIES && id === null; i++) {
      // 作るたびに一覧を読み直す(ほかで同じ URL 名が先に使われたときは、次の名前で作り直す)
      const pages = await listLpPages();
      slug = setupSlug(pages.length, pages.some((p) => p.isHome), pages.map((p) => p.slug));
      const made = await createSetupPage({ title, slug, draft });
      if (made !== "slug") id = made;
    }
  } catch {
    return { error: FAILED };
  }
  if (id === null) return { error: FAILED };
  // ここから先は、ページはもう作られている(失敗しても、一覧に「かんたん開設の途中」として残り、そこから続けられる。作り直して二重にしない)
  await lpHost.audit.record("lp.create", { pageId: id, details: { title, slug, template: template.id, setup: true } });
  if (access.publish && !(await listLpPages()).some((p) => p.isHome)) {
    await setLpHome(id, true);
    await lpHost.audit.record("lp.home", { pageId: id, details: { title, slug, home: true } });
  }
  const kind = businessKindOf(template.industry);
  if (kind && access.publish) {
    const settings = await getLpSettings();
    if (!settings.businessKind) {
      await saveLpSettings({ ...settings, businessKind: kind });
      await lpHost.audit.record("lp.settings", { pageId: null, details: { businessKind: [settings.businessKind, kind] } });
    }
  }
  refresh();
  redirect(`/admin/lp/setup/${id}?step=2`);
}

/** 手順 1 へ戻って、別の見本を選び直した。目印つきのページだけ、中身を作り直す(名前・URL 名・ホームは変えない)。同じ見本なら何も変えない */
export async function reselectSetup(_: SetupFormState, fd: FormData): Promise<SetupFormState> {
  const access = await lpAccess();
  const denied = editDeniedReason(access);
  if (denied) return { error: denied };
  const id = idOf(fd);
  const template = getTemplate(text(fd, "template"));
  if (!template) return { error: "その見本は使えなくなりました。ほかのものを選んでください" };
  const page = id ? await getLpPage(id) : null;
  if (!page) return { error: MISSING };
  if (!page.setup) return { error: NOT_SETUP };
  if (page.draft.sample?.template !== template.id) {
    const base = text(fd, "base");
    if (base !== page.updatedAt) return { error: CONFLICT };
    const fresh = buildTemplateDoc(withMycrm(template, mycrmHint(await lpHost.data.load({ live: false }))), undefined, availableSectionTypes((await lpHost.features()).sources));
    // それまでに足した写真は、新しい見本に写真を並べる場所があるときだけ移す(無いときは並ばない。手順 1 の画面で伝えてある)
    const { doc } = carryPhotos(fresh, galleryPhotos(page.draft));
    const saved = await saveSetupDraft(id, doc, page.updatedAt);
    if (saved === "conflict") return { error: CONFLICT };
    if (saved === "missing") return { error: MISSING };
    if (saved === "notSetup") return { error: NOT_SETUP };
    await lpHost.audit.record("lp.update", { pageId: id, details: { title: page.title, setup: "template", template: template.id } });
    refresh();
  }
  redirect(`/admin/lp/setup/${id}?step=2`);
}

const assetUrlOk = (u: string) => u.startsWith(lpAssetUrl("")) && LP_ASSET_ID_RE.test(u.slice(lpAssetUrl("").length));

/** 手順 2 の写真を、見本の最初のギャラリーへ足す(urls = 保存できた写真)。base = 画面が持つ updatedAt。違えば上書きしない */
export async function addSetupPhotos(pageId: number, base: string, urls: string[]): Promise<SetupSaveState> {
  return changePhotos(pageId, base, (doc) => addPhotos(doc, urls.filter((u) => typeof u === "string" && assetUrlOk(u))));
}

/** 手順 2 の写真を 1 枚、ギャラリーの並びから外す(写真のファイルは残す) */
export async function removeSetupPhoto(pageId: number, base: string, url: string): Promise<SetupSaveState> {
  return changePhotos(pageId, base, (doc) => removePhoto(doc, String(url)));
}

async function changePhotos(pageId: number, base: string, change: (doc: LpDoc) => LpDoc): Promise<SetupSaveState> {
  const denied = editDeniedReason(await lpAccess());
  if (denied) return { error: denied };
  const page = Number.isInteger(pageId) && pageId > 0 ? await getLpPage(pageId) : null;
  if (!page) return { error: MISSING };
  if (!page.setup) return { error: NOT_SETUP };
  if (typeof base !== "string" || base !== page.updatedAt) return { error: CONFLICT, conflict: true };
  const doc = change(page.draft);
  // AI の下書きの出どころの印は、写真の出し入れでは外さない(文は変わらないため)
  const saved = await saveSetupDraft(pageId, doc, page.updatedAt, page.setupAi ? { ai: page.setupAi } : undefined);
  if (saved === "conflict") return { error: CONFLICT, conflict: true };
  if (saved === "missing") return { error: MISSING };
  if (saved === "notSetup") return { error: NOT_SETUP };
  return { ok: true, updatedAt: saved, photos: galleryPhotos(doc) };
}

/**
 * 手順 3「編集画面で開く」。目印を外して(下書きを書き直す)編集画面へ移る。
 * gbp = "1" のときは、「Google ビジネスプロフィールと同じ店名・住所・電話」の確認を記録する(公開できる人で、店名・住所・電話のどれかが入っているときだけ。
 * 記録の中身は、ブラウザから受け取らず、サーバーがいまの店舗情報から作る = 編集画面の saveGbpCheck("same") と同じ)
 */
export async function finishSetup(_: SetupFormState, fd: FormData): Promise<SetupFormState> {
  const access = await lpAccess();
  const denied = editDeniedReason(access);
  if (denied) return { error: denied };
  const id = idOf(fd);
  const page = id ? await getLpPage(id) : null;
  if (!page) return { error: MISSING };
  if (!page.setup) return { error: NOT_SETUP };
  if (text(fd, "base") !== page.updatedAt) return { error: CONFLICT };
  const saved = await saveSetupDraft(id, page.draft, page.updatedAt, { finish: true });
  if (saved === "conflict") return { error: CONFLICT };
  if (saved === "missing") return { error: MISSING };
  if (saved === "notSetup") return { error: NOT_SETUP };
  await lpHost.audit.record("lp.update", { pageId: id, details: { title: page.title, setup: "finish" } });
  if (text(fd, "gbp") === "1" && access.publish) {
    const [s, data] = await Promise.all([getLpSettings(), lpHost.data.load({ live: false })]);
    const { name, address, phone } = data.shop;
    if ([name, address, phone].some((v) => v.trim())) {
      await saveLpSettings({ ...s, gbpCheck: { at: new Date().toISOString(), key: gbpKey(data.shop), none: false } });
      await lpHost.audit.record("lp.settings", { pageId: null, details: { gbpCheck: "same" } });
    }
  }
  refresh();
  redirect(`/admin/lp-editor/${id}?welcome=template`);
}
