import { redirect } from "next/navigation";
import { deniedHref } from "@/lib/mycrm/embed-view";
import { adminHomeFor } from "@/lib/site-routes";
import { lpAccess } from "@/lp/public";

/** 管理画面のトップ(/admin)。LP を開ける人は LP 作成へ、開けない人(権限が無いスタッフ)は設定へ。MyCRM の中から入った人が LP 作成を押して開けなかったとき(?denied=lp)は、設定へ移さず「まだ使えません」の案内へ */
export default async function AdminHome({ searchParams }: PageProps<"/admin">) {
  const view = (await lpAccess()).view;
  if (!view && (await searchParams).denied === "lp") redirect(await deniedHref("lp", adminHomeFor(false)));
  redirect(adminHomeFor(view));
}
