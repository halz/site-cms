import type { Metadata } from "next";
import { SiteScreen } from "../site-screen";

export const metadata: Metadata = { title: "ナビ・フッター（フッター）" };

export default function LpSiteFooterPage() {
  return <SiteScreen tab="footer" />;
}
