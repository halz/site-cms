import type { Metadata } from "next";
import { getEffectiveSettings } from "@/lib/shop-info";
import { LoginForm } from "./login-form";

export const metadata: Metadata = { title: "ログイン" };

export default async function LoginPage({ searchParams }: PageProps<"/admin/login">) {
  const { next } = await searchParams;
  // 「サイト管理」を基本にし、店舗名が設定されていれば店舗名を出す
  const name = (await getEffectiveSettings()).shopName.trim() || "サイト管理";
  return (
    <main className="ab-app flex min-h-dvh items-center justify-center px-4">
      <div className="w-full max-w-[360px] overflow-hidden rounded-xl border border-line-strong bg-popover shadow-overlay">
        <div className="flex items-center gap-3 border-b border-line-strong px-6 py-5">
          <span className="flex size-9 items-center justify-center rounded-lg bg-muted text-[16px] font-semibold shadow-raised">{name.slice(0, 1)}</span>
          <div>
            <h1 className="text-[16px] leading-none font-semibold">{name}</h1>
            <p className="mt-1.5 text-[12px] leading-none text-subtle">サイトの管理にログイン</p>
          </div>
        </div>
        <LoginForm next={typeof next === "string" ? next : "/admin"} />
      </div>
    </main>
  );
}
