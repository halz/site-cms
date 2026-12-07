import { redirect } from "next/navigation";
import { ADMIN_HOME } from "@/lib/site-routes";

/** 管理画面のトップ(/admin)は LP 作成へ */
export default function AdminHome() {
  redirect(ADMIN_HOME);
}
