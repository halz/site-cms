import { connection } from "next/server";
import type { Metadata } from "next";
import Link from "next/link";
import { ChevronRight, PlugIcon, SearchIcon } from "@/components/icons";
import { PageHeader } from "@/components/page-header";
import { InstagramIcon, MapPinIcon } from "@/components/editor-icons";
import { isGodMode } from "@/lib/auth";
import { getMycrmActive } from "@/lib/mycrm/store";
import { getFaviconVersion } from "@/lib/settings";
import { getShopInfo } from "@/lib/shop-info";
import { getConn } from "@/lib/mycrm/store";
import { socialAccess } from "@/lib/social/access";
import { getSocialSettings } from "@/lib/social/store";
import { getLpSettings, LpFromBack, LpSiteSettingsForm, LpSnsSettingsCard } from "@/lp/public";
import { FaviconForm } from "./favicon-form";
import { SettingsForm } from "./settings-form";

export const metadata: Metadata = { title: "設定" };

export default async function SettingsPage({ searchParams }: PageProps<"/admin/settings">) {
  // DB の最新状態を毎回表示する(ビルド時に静的生成させない)
  await connection();
  const [shopInfo, conn, lp, iconVersion, lpSettings, sp, social, god, my] = await Promise.all([getShopInfo(), getConn(), socialAccess(), getFaviconVersion(), getLpSettings(), searchParams, getSocialSettings(), isGodMode(), getMycrmActive()]);
  return (
    <div className="mx-auto max-w-3xl space-y-4">
      <PageHeader title="設定" />
      <LpFromBack from={sp.from} />
      <ul className="list">
        {god && (
          <li>
            <Link href="/admin/settings/mycrm" className="flex min-h-12 items-center gap-3 px-4 text-[14px] transition-colors hover:bg-hover max-sm:py-2">
              <PlugIcon className="size-3.5 text-subtle" />
              <span className="flex-1">MyCRM 連携（メニュー・スタッフ・キャンペーン・Web 予約）</span>
              <ChevronRight className="size-3 text-subtle" />
            </Link>
          </li>
        )}
        {lp.view && (
          <>
            <li>
              <Link href="/admin/settings/instagram" className="flex min-h-12 items-center gap-3 px-4 text-[14px] transition-colors hover:bg-hover max-sm:py-2">
                <InstagramIcon className="size-3.5 text-subtle" />
                <span className="flex-1">Instagram 連携（アカウント・投稿の取り込み）</span>
                <ChevronRight className="size-3 text-subtle" />
              </Link>
            </li>
            <li>
              <Link href="/admin/settings/google" className="flex min-h-12 items-center gap-3 px-4 text-[14px] transition-colors hover:bg-hover max-sm:py-2">
                <MapPinIcon className="size-3.5 text-subtle" />
                <span className="flex-1">Google 連携（地図・口コミ・ビジネスプロフィール）</span>
                <ChevronRight className="size-3 text-subtle" />
              </Link>
            </li>
            <li>
              <Link href="/admin/settings/search" className="flex min-h-12 items-center gap-3 px-4 text-[14px] transition-colors hover:bg-hover max-sm:py-2">
                <SearchIcon className="size-3.5 text-subtle" />
                <span className="flex-1">検索と AI への表示（検索に載せる・AI の使い方・シェアの画像）</span>
                <ChevronRight className="size-3 text-subtle" />
              </Link>
            </li>
          </>
        )}
      </ul>
      <FaviconForm current={iconVersion ? `/api/favicon?v=${encodeURIComponent(iconVersion)}` : "/icon.svg"} custom={Boolean(iconVersion)} />
      {/* サイトの設定(業種・予約ボタンの行き先) */}
      <LpSiteSettingsForm value={lpSettings} webBooking={false} mycrmBooking={Boolean(my?.snapshot.booking)} canEdit={lp.manage} />
      {/* SNS・連絡先(X・YouTube・LINE など。Instagram は連携の設定を読むだけ) */}
      <LpSnsSettingsCard instagramHandle={social.instagramHandle || null} canEdit={lp.manage} />
      <SettingsForm settings={shopInfo.raw} inherit={{ from: shopInfo.from, values: shopInfo.effective, mycrmUrl: shopInfo.from.hours && conn ? `${conn.url}/settings` : null }} />
    </div>
  );
}
