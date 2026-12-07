import type { Metadata } from "next";

// 管理画面の名前(ルートの「… サイト管理」)が、お客様のタブに出ないようにする
export const metadata: Metadata = { title: { absolute: "ページが見つかりません" }, robots: { index: false, follow: false } };

/** 公開 LP の 404(管理画面へのリンクは出さない) */
export default function LpNotFound() {
  return (
    <main className="flex min-h-dvh flex-col items-center justify-center bg-white px-6 text-center text-[#161616]" style={{ colorScheme: "light" }}>
      <p className="text-[40px] leading-none font-semibold text-[#b5b5b5] tabular-nums">404</p>
      <h1 className="mt-4 text-[17px] font-medium">ページが見つかりません</h1>
      <p className="mt-2 text-[13px] leading-relaxed text-[#6b6b6b]">URL が間違っているか、ページの公開が終了した可能性があります。</p>
    </main>
  );
}
