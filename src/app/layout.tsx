import type { Metadata, Viewport } from "next";
import { GeistSans } from "geist/font/sans";
import "./globals.css";

export const metadata: Metadata = {
  title: { default: "Rota Hair 管理", template: "%s | Rota Hair 管理" },
  description: "Rota Hair バックオフィス",
  robots: { index: false, follow: false },
};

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
