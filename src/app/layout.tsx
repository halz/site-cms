import type { Metadata, Viewport } from "next";
import { GeistSans } from "geist/font/sans";
import { getFaviconVersion } from "@/lib/settings";
import { getEffectiveSettings } from "@/lib/shop-info";
import { lpIconUrl } from "@/lp/public-edge";
import "./globals.css";

export async function generateMetadata(): Promise<Metadata> {
  // 設定でアイコンを変えていればそれを、なければ既定の /icon.svg を使う(版が URL に入るので、変更はすぐ反映される)。
  // 管理画面の /api/favicon ではなく、公開用の /site-assets/icon/<版> を指す(公開ページの 404 の画面にも、同じアイコンが出て、検索サービスも取れる)
  const v = await getFaviconVersion().catch(() => null);
  const icon = lpIconUrl(v);
  // 「サイト管理」を基本にし、店舗名が設定されていれば添える
  const name = (await getEffectiveSettings().catch(() => null))?.shopName.trim() ?? "";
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

// 初回描画前にテーマとサイドバー幅を反映する(ちらつき防止)。
// MyCRM の画面の中(別 origin の iframe)で開かれているときだけ、さらに:
//  ・<html data-embed="1"> を付ける(メニュー・ヘッダーなどを隠す CSS は globals.css。<html> の属性なので、画面の切り替え・再描画・再読み込みでも消えない)
//  ・URL の ?embed_theme=light|dark を sessionStorage に移して URL から消す。sessionStorage の値は localStorage の "theme" より優先
//  ・親(window.parent)からの {type:"mycrm-theme", theme} で見た目を切り替える。送り主が親の window でなければ無視。ancestorOrigins が使えるときは、親の origin とも突き合わせる
//  ・「新しいタブで開く」管理画面内へのリンクは、枠の中(同じ iframe)で開く(別タブでは、枠の中だけの Cookie が使えない)。data-new-tab を付けたリンクだけは、本当に新しいタブで開く(オーナーのパスワードで入り直すため)
// 枠の外では何も変わらない
const bootScript = `(function(){try{
var d=document.documentElement,t=null,fr=false;
try{t=localStorage.getItem("theme")}catch(e){}
try{var ao=location.ancestorOrigins;fr=window.top!==window.self&&!(ao&&ao.length&&ao[0]===location.origin)}catch(e){fr=true}
if(fr){
d.dataset.embed="1";
var ok=function(v){return v==="light"||v==="dark"};
try{
var u=new URL(location.href),q=u.searchParams.get("embed_theme");
if(q!==null){u.searchParams.delete("embed_theme");history.replaceState(history.state,"",u.pathname+u.search+u.hash)}
if(ok(q))try{sessionStorage.setItem("embed_theme",q)}catch(e){}
var s=null;try{s=sessionStorage.getItem("embed_theme")}catch(e){}
t=ok(s)?s:ok(q)?q:t;
}catch(e){}
addEventListener("message",function(e){
var m=e.data;
if(e.source!==window.parent||!m||m.type!=="mycrm-theme"||!ok(m.theme))return;
var ao=location.ancestorOrigins;if(ao&&ao.length&&e.origin!==ao[0])return;
try{sessionStorage.setItem("embed_theme",m.theme)}catch(x){}
d.dataset.theme=m.theme;
});
addEventListener("click",function(e){
var a=e.target&&e.target.closest&&e.target.closest("a[target=_blank]");
if(a&&!a.hasAttribute("data-new-tab")&&a.origin===location.origin&&(a.pathname==="/admin"||a.pathname.indexOf("/admin/")===0))a.target="_self";
},true);
}
var dark=t==="dark"||(t!=="light"&&matchMedia("(prefers-color-scheme: dark)").matches);
d.dataset.theme=dark?"dark":"light";
try{var w=parseInt(localStorage.getItem("sidebar-width")||"",10);
if(w>=200&&w<=400)d.style.setProperty("--sidebar-width",w+"px")}catch(e){}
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
