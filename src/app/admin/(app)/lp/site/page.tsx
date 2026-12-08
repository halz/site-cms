import type { Metadata } from "next";
import { SiteScreen } from "./site-screen";

export const metadata: Metadata = { title: "ナビ・フッター" };

export default function LpSiteNavPage() {
  return <SiteScreen tab="nav" />;
}
