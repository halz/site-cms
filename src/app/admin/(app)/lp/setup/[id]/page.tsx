import type { Metadata } from "next";
import { notFound, redirect } from "next/navigation";
import { connection } from "next/server";
import Link from "next/link";
import { PageHeader, Tag } from "@/lp/host/ui";
import { lpHost } from "@/lp/host/server";
import { requireLpView } from "@/lp/server/guards";
import { getLpPage } from "@/lp/server/store";
import { fixKey, needsFix } from "@/lp/core/needs";
import { emptiedRows, filledRows, SETUP_POST_TEXT_MAX, shopMaterial } from "@/lp/core/setup-ai";
import { lpSite } from "@/lp/host/site";
import { firstGallery, galleryPhotos, parseSetupStep, shopFieldsShown } from "@/lp/core/setup";
import { FinishForm } from "../finish-form";
import { FixSections } from "../fix-sections";
import { SetupMaterials } from "../materials";
import { ShopInfoTable } from "../shop-table";
import { SetupStepper } from "../stepper";

export const metadata: Metadata = { title: "かんたん開設" };

// AI に聞く操作(手順 2 の「下書きを作る」)は、答えが返るまで最長 75 秒待つ(core/setup-ai.ts の SETUP_AI_TIMEOUT_MS)。
// このページの操作が、それより先に打ち切られないように、実行時間の上限を 85 秒にする(ページ単位の設定が、このページから呼ぶ操作の上限になる)
export const maxDuration = 85;

/**
 * かんたん開設 手順 2「材料を集める」(?step=2)・手順 3「下書きを確かめる」(?step=3)。
 * ページが無ければ 404。かんたん開設の目印が無いページ(終わったページ・手で作ったページ)は、編集画面へ移す。step が 2・3 以外なら 2
 */
const OPTIONAL_NOTE =
  "空にしたところのうち、入れなくても公開できる項目(所要時間や数字など)は、空のままなら公開ページに出ません。編集画面の「未入力」に数えるのは、入れないと困る項目だけです。";

export default async function SetupStepPage({ params, searchParams }: PageProps<"/admin/lp/setup/[id]">) {
  await connection();
  const access = await requireLpView();
  if (!access.edit) redirect("/admin/lp");
  const { id: rawId } = await params;
  const id = Number(rawId);
  const page = Number.isInteger(id) && id > 0 ? await getLpPage(id) : null;
  if (!page) notFound();
  if (!page.setup) redirect(`/admin/lp-editor/${page.id}`);
  const step = parseSetupStep((await searchParams).step);
  const data = await lpHost.data.load({ live: false });
  const shown = shopFieldsShown(page.draft);
  const photos = galleryPhotos(page.draft);
  const hasGallery = firstGallery(page.draft) !== null;
  const backTo1 = `/admin/lp/setup?page=${page.id}`;

  // AI を使う道のり: AI が使える(設定が済んでいて、今月の回数が残っている)か、下書きに AI の目印があるとき
  const ai = await lpHost.ai.status();
  const aiOn = ai.ready && ai.remaining !== 0;
  const aiFlow = aiOn || page.setupAi !== null;
  // 設定 → AI 連携を開けるのはオーナーだけ(それ以外の人には、リンクを出さず、頼む文にする)
  const owner = await lpHost.auth.isProvider();

  if (step === 2) {
    if (aiOn) {
      const ig = data.instagram?.connected ? data.instagram : null;
      const captions = ig ? new Map((await lpHost.data.instagramCaptions(ig.posts.map((p) => p.id), SETUP_POST_TEXT_MAX)).map((c) => [c.id, c.text])) : new Map<string, string>();
      return (
        <Wide>
          <PageHeader title="かんたん開設" back={backTo1} />
          <SetupMaterials
            pageId={page.id}
            initialBase={page.updatedAt}
            initialPhotos={photos}
            hasGallery={hasGallery}
            backHref={backTo1}
            nextHref={`/admin/lp/setup/${page.id}?step=3`}
            ai={{
              remaining: ai.remaining,
              hasMark: page.setupAi !== null,
              base: shopMaterial(data),
              ig: ig ? { posts: ig.posts.filter((p) => captions.has(p.id)).map((p) => ({ id: p.id, src: p.src, alt: p.alt, video: Boolean(p.video), caption: captions.get(p.id) ?? "" })) } : null,
              igLink: lpSite.adminLinks.instagram,
              owner,
            }}
          >
            <ShopInfoTable shop={data.shop} shown={shown} />
          </SetupMaterials>
        </Wide>
      );
    }
    return (
      <Wide>
        <PageHeader title="かんたん開設" back={backTo1} />
        <SetupStepper current={2} ai={aiFlow} />
        {/* 今月の AI の回数を使い切った(設定は済んでいる)ときの、1 行の説明 */}
        {ai.ready && ai.remaining === 0 && (
          <p className="banner-warning mb-3" data-testid="setup-ai-used-up">
            今月の AI の回数を使い切りました。見本の文のまま作れます。(回数は来月 1 日に戻ります)
          </p>
        )}
        <h2 className="mb-1 text-[16px] font-semibold">材料を集める</h2>
        <p className="mb-4 text-[14px] leading-relaxed text-soft" data-testid="setup-ai-note">
          {ai.ready ? "" : "AI は使えない設定です。"}
          {ai.ready ? "" : owner ? (
            <>
              <Link href="/admin/settings/ai" className="inline-flex min-h-11 items-center text-accent underline" data-testid="setup-ai-settings-link">
                AI 連携の設定を開く
              </Link>
              。
            </>
          ) : (
            <span data-testid="setup-ai-ask-owner">オーナーに、AI 連携の設定を頼んでください。</span>
          )}
          見本の文に、店舗情報を入れて下書きを作ります。
        </p>
        <SetupMaterials pageId={page.id} initialBase={page.updatedAt} initialPhotos={photos} hasGallery={hasGallery} backHref={backTo1} nextHref={`/admin/lp/setup/${page.id}?step=3`}>
          <ShopInfoTable shop={data.shop} shown={shown} />
        </SetupMaterials>
      </Wide>
    );
  }

  const fix = needsFix(page.draft);
  // AI の下書き(目印あり)のときだけ: 材料から入れた欄と、検査で空にした欄(recommended に入っていなくても「ここを入れてください」)
  const mark = page.setupAi;
  const made = mark ? filledRows(page.draft, mark) : [];
  const known = new Set(fix.empty.map(fixKey));
  const extraEmpty = mark ? emptiedRows(page.draft, mark).filter((r) => !known.has(fixKey(r))) : [];
  const emptyCount = fix.empty.length + extraEmpty.length;
  const optionalNote = mark && extraEmpty.length >= 1;
  const legend = mark
    ? "「材料から入れた」は、渡した材料にあった内容から作った文です。「見本の文」は、見本にもとから入っている文章で、お店の内容に書き換えてから公開します。「! ここを入れてください」は、材料にない(または確かめられない)ので空にしたところです。"
    : "「見本の文」は、見本にもとから入っている文章です。お店の内容に書き換えてから公開します。「! ここを入れてください」は、まだ空のところです。";
  const { name, address, phone } = data.shop;
  const showGbp = access.publish && [name, address, phone].some((v) => v.trim());
  return (
    <Wide>
      <PageHeader title="かんたん開設" back={`/admin/lp/setup/${page.id}?step=2`} />
      <SetupStepper current={aiFlow ? 4 : 3} ai={aiFlow} />
      <h2 className="mb-1 text-[16px] font-semibold">下書きを確かめる</h2>
      <p className="mb-3 text-[14px] leading-relaxed text-soft max-sm:hidden">下書きができました。まだ公開されていません。直す所を、上から順に確かめましょう。直すのは、次の編集画面です。</p>
      {/* 幅 640 未満は短くする(札の意味は、下の「札の見かた」を開くと読める) */}
      <div className="mb-3 space-y-1 text-[14px] leading-relaxed text-soft sm:hidden" data-testid="fix-intro-short">
        <p>下書きができました。まだ公開されていません。</p>
        <p>直す所を上から確かめましょう。直すのは、次の編集画面です。</p>
      </div>
      <div className="mb-4 flex flex-wrap items-center gap-2" data-testid="fix-tags">
        {made.length > 0 && (
          <Tag tone="green">
            <span aria-hidden>✓ </span>材料から入れた {made.length}
          </Tag>
        )}
        {fix.sample.length > 0 && <Tag tone="blue">見本の文のまま {fix.sample.length}</Tag>}
        {emptyCount > 0 && (
          <Tag tone="amber">
            <span aria-hidden>! </span>未入力 {emptyCount}
          </Tag>
        )}
        {hasGallery && <span className="text-[13px] text-soft">追加した写真 {photos.length} 枚</span>}
      </div>
      <p className="mb-4 text-[13px] leading-relaxed text-soft max-sm:hidden">{legend}</p>
      <details className="group mb-4 text-[13px] sm:hidden" data-testid="fix-legend">
        <summary className="flex min-h-11 cursor-pointer items-center gap-2 font-medium text-foreground">
          <span className="underline underline-offset-2">札の見かた</span>
          <span aria-hidden className="text-[13px] font-normal text-soft">
            <span className="group-open:hidden">開く ▾</span>
            <span className="hidden group-open:inline">閉じる ▴</span>
          </span>
        </summary>
        <p className="leading-relaxed text-soft">{legend}</p>
        {/* 幅 640 未満は、ここ(「札の見かた」の中)に入れる。説明とカードの間を、4〜5 行の文で押し下げないため */}
        {optionalNote && (
          <p className="mt-2 leading-relaxed text-soft" data-testid="fix-optional-note-sm">
            {OPTIONAL_NOTE}
          </p>
        )}
      </details>
      {optionalNote && (
        <p className="mb-4 text-[13px] leading-relaxed text-soft max-sm:hidden" data-testid="fix-optional-note">
          {OPTIONAL_NOTE}
        </p>
      )}
      <FinishForm pageId={page.id} base={page.updatedAt} showGbp={showGbp} backHref={`/admin/lp/setup/${page.id}?step=2`}>
        <div className="space-y-4">
          <ShopInfoTable shop={data.shop} shown={shown} />
          <FixSections doc={page.draft} made={made} extraEmpty={extraEmpty} />
        </div>
      </FinishForm>
    </Wide>
  );
}

/**
 * 手順 2〜4 の外側。手順 1(setup/page.tsx)と同じ外側の幅(1120px・中央)に入れ、中身は 860px で左に寄せる
 * (4 つの手順で、手順の帯と見出しの左端が同じ位置になる)
 */
function Wide({ children }: { children: React.ReactNode }) {
  return (
    <div className="mx-auto max-w-[1120px]">
      <div className="max-w-[860px]">{children}</div>
    </div>
  );
}
