import { connection } from "next/server";
import type { Metadata } from "next";
import Link from "next/link";
import { CalendarIcon, ChatIcon, ChevronRight, ClipboardIcon, ScanIcon, ScissorsIcon, TagIcon, UsersIcon } from "@/components/icons";
import { PageHeader } from "@/components/page-header";
import { InstagramIcon, MapPinIcon } from "@/components/editor-icons";
import { isCmsMode } from "@/lib/app-mode";
import { getFaviconVersion, getSettings } from "@/lib/settings";
import { socialAccess } from "@/lib/social/access";
import { getLpSettings, LpSiteSettingsForm } from "@/lp/public";
import { FaviconForm } from "./favicon-form";
import { SettingsForm } from "./settings-form";

export const metadata: Metadata = { title: "設定" };

export default async function SettingsPage() {
  // DB の最新状態を毎回表示する(ビルド時に静的生成させない)
  await connection();
  const cms = isCmsMode();
  const [s, lp, iconVersion, lpSettings] = await Promise.all([getSettings(), socialAccess(), getFaviconVersion(), getLpSettings()]);
  return (
    <div className="mx-auto max-w-3xl space-y-4">
      <PageHeader title="設定" />
      <ul className="list">
        {/* サロンの管理画面だけの設定(CMS モードでは出さない) */}
        {!cms && (
          <>
            <li>
              <Link href="/admin/settings/menus" className="flex h-12 items-center gap-3 px-4 text-[14px] transition-colors hover:bg-hover">
                <ScissorsIcon className="size-3.5 text-subtle" />
                <span className="flex-1">メニュー・料金・工程（手が空く時間）</span>
                <ChevronRight className="size-3 text-subtle" />
              </Link>
            </li>
            <li>
              <Link href="/admin/settings/staff" className="flex h-12 items-center gap-3 px-4 text-[14px] transition-colors hover:bg-hover">
                <UsersIcon className="size-3.5 text-subtle" />
                <span className="flex-1">スタッフ（2 人以上で担当ごとのタイムライン）</span>
                <ChevronRight className="size-3 text-subtle" />
              </Link>
            </li>
            <li>
              <Link href="/admin/promotions" className="flex h-12 items-center gap-3 px-4 text-[14px] transition-colors hover:bg-hover">
                <TagIcon className="size-3.5 text-subtle" />
                <span className="flex-1">プロモーション（セット価格）</span>
                <ChevronRight className="size-3 text-subtle" />
              </Link>
            </li>
            <li>
              <Link href="/admin/settings/booking" className="flex h-12 items-center gap-3 px-4 text-[14px] transition-colors hover:bg-hover">
                <CalendarIcon className="size-3.5 text-subtle" />
                <span className="flex-1">Web 予約（予約ページ・事前アンケート・受付ルール・予約不可の時間）</span>
                <ChevronRight className="size-3 text-subtle" />
              </Link>
            </li>
            <li>
              <Link href="/admin/settings/consent" className="flex h-12 items-center gap-3 px-4 text-[14px] transition-colors hover:bg-hover">
                <ClipboardIcon className="size-3.5 text-subtle" />
                <span className="flex-1">同意書（カラーなど施術前の同意文面・署名）</span>
                <ChevronRight className="size-3 text-subtle" />
              </Link>
            </li>
            <li>
              <Link href="/admin/settings/checkin" className="flex h-12 items-center gap-3 px-4 text-[14px] transition-colors hover:bg-hover">
                <ScanIcon className="size-3.5 text-subtle" />
                <span className="flex-1">チェックイン（NFC / QR での来店受付・受付待ち・通知）</span>
                <ChevronRight className="size-3 text-subtle" />
              </Link>
            </li>
            <li>
              <Link href="/admin/settings/line" className="flex h-12 items-center gap-3 px-4 text-[14px] transition-colors hover:bg-hover">
                <ChatIcon className="size-3.5 text-subtle" />
                <span className="flex-1">LINE 連携（ログイン・チャットでの返信・メッセージ送信）</span>
                <ChevronRight className="size-3 text-subtle" />
              </Link>
            </li>
          </>
        )}
        {lp.view && (
          <>
            <li>
              <Link href="/admin/settings/instagram" className="flex h-12 items-center gap-3 px-4 text-[14px] transition-colors hover:bg-hover">
                <InstagramIcon className="size-3.5 text-subtle" />
                <span className="flex-1">Instagram 連携（アカウント・投稿の取り込み・スタッフ）</span>
                <ChevronRight className="size-3 text-subtle" />
              </Link>
            </li>
            <li>
              <Link href="/admin/settings/google" className="flex h-12 items-center gap-3 px-4 text-[14px] transition-colors hover:bg-hover">
                <MapPinIcon className="size-3.5 text-subtle" />
                <span className="flex-1">Google 連携（地図・口コミ・ビジネスプロフィール）</span>
                <ChevronRight className="size-3 text-subtle" />
              </Link>
            </li>
          </>
        )}
      </ul>
      <FaviconForm current={iconVersion ? `/api/favicon?v=${encodeURIComponent(iconVersion)}` : "/icon.svg"} custom={Boolean(iconVersion)} />
      {/* CMS モード: サイトの設定(業種・予約ボタンの行き先)もここで。サロンの管理画面では「LP 作成」の画面にある */}
      {cms && <LpSiteSettingsForm value={lpSettings} webBooking={false} canEdit={lp.manage} />}
      <SettingsForm settings={s} cms={cms} />
    </div>
  );
}
