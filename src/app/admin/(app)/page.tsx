import { redirect } from "next/navigation";
import { adminHomeFor } from "@/lib/site-routes";
import { lpAccess } from "@/lp/public";

/** 管理画面のトップ(/admin)。LP を開ける人は LP 作成へ、開けない人(権限が無いスタッフ)は設定へ */
export default async function AdminHome() {
  redirect(adminHomeFor((await lpAccess()).view));
}
