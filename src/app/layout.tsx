import type { Metadata, Viewport } from "next";
import { GeistSans } from "geist/font/sans";
import { isCmsMode } from "@/lib/app-mode";
import { getFaviconVersion, getSettings } from "@/lib/settings";
import "./globals.css";

export async function generateMetadata(): Promise<Metadata> {
  // 設定でアイコンを変えていればそれを、なければ既定の /icon.svg を使う(?v= で変更をすぐ反映)
  const v = await getFaviconVersion().catch(() => null);
  const icon = v ? `/api/favicon?v=${encodeURIComponent(v)}` : "/icon.svg";
  // CMS モード(サイトの管理画面)では、お店の名前を出す
  const name = isCmsMode() ? ((await getSettings().catch(() => null))?.shopName.trim() || "サイト") : "Rota Hair";
  return {
    title: { default: `${name} 管理`, template: `%s | ${name} 管理` },
    description: isCmsMode() ? `${name} サイトの管理` : "Rota Hair バックオフィス",
    robots: { index: false, follow: false },
    icons: { icon, apple: v ? icon : undefined },
  };
}

export const viewport: Viewport = {
  width: "device-width",
  initialScale: 1,
  themeColor: [
    { media: "(prefers-color-scheme: light)", color: "#fbfbfa" },
    { media: "(prefers-color-scheme: dark)", color: "#161616" },
  ],
};

// 初回描画前にテーマとサイドバー幅を反映する(ちらつき防止)
const bootScript = `(function(){try{
var d=document.documentElement,t=localStorage.getItem("theme");
var dark=t==="dark"||(t!=="light"&&matchMedia("(prefers-color-scheme: dark)").matches);
d.dataset.theme=dark?"dark":"light";
var w=parseInt(localStorage.getItem("sidebar-width")||"",10);
if(w>=200&&w<=400)d.style.setProperty("--sidebar-width",w+"px");
}catch(e){}})();`;

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html lang="ja" className={`h-full ${GeistSans.variable}`} suppressHydrationWarning>
      <head>
        <script dangerouslySetInnerHTML={{ __html: bootScript }} />
      </head>
      <body className="min-h-full">{children}</body>
    </html>
  );
}
