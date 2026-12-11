import type { Metadata, Viewport } from "next";
import { GeistSans } from "geist/font/sans";
import { getFaviconVersion, getSettings } from "@/lib/settings";
import { lpIconUrl } from "@/lp/public-edge";
import "./globals.css";

export async function generateMetadata(): Promise<Metadata> {
  // 設定でアイコンを変えていればそれを、なければ既定の /icon.svg を使う(版が URL に入るので、変更はすぐ反映される)。
  // 管理画面の /api/favicon ではなく、公開用の /site-assets/icon/<版> を指す(公開ページの 404 の画面にも、同じアイコンが出て、検索サービスも取れる)
  const v = await getFaviconVersion().catch(() => null);
  const icon = lpIconUrl(v);
  // 「サイト管理」を基本にし、店舗名が設定されていれば添える
  const name = (await getSettings().catch(() => null))?.shopName.trim() ?? "";
  const base = name ? `${name} サイト管理` : "サイト管理";
  return {
    title: { default: base, template: `%s | ${base}` },
    description: name ? `${name} のサイトの管理` : "サイトの管理",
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
