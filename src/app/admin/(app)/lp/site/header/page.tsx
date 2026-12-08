import type { Metadata } from "next";
import { SiteScreen } from "../site-screen";

export const metadata: Metadata = { title: "ナビ・フッター（ヘッダー）" };

export default function LpSiteHeaderPage() {
  return <SiteScreen tab="header" />;
}
