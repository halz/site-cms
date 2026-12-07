// 飲食「モノトーン」: 無彩色と写真が主役の、静かな一軒(バー・カフェ・小さな店向け。セクションは少なめ)
// 文章の ◯ は、お店の数字・名前・時刻・値段に書き換える場所。「例:」で始まる文章は、お店のルールに書き換える例

import { type LpTemplate, NO_LINKS, templateSection as sec } from "./types";

export const RESTAURANT_MONO: LpTemplate = {
  id: "restaurant-mono",
  industry: "restaurant",
  label: "モノトーン",
  summary: "無彩色と写真が主役の、静かな一軒",
  tags: ["白黒", "写真主役", "少なめ"],
  theme: { palette: "mono", font: "sans", motion: "none", layout: "standard" },
  // 設計は「ヘッダーのボタンだけ」。いまの 3 つ(下 / 横 / なし)に近いものが無いので「なし」にして、ヘッダーを常に出す
  fixedCta: "none",
  header: { show: "always", style: "bar", tone: "base" },
  headerLinks: ["price", "news", "info", "contact"],
  design: { style: "minimal", color: { kind: "preset", id: "mono" }, density: "airy", fixedCta: "header" },
  sampleShop: { name: "サンプルバル", address: "東京都〇〇区〇〇 7-8-9", phone: "03-0000-0000", openMin: 1080, closeMin: 1440, closedWeekdays: [0] },
  sections: [
    sec("hero", "center", {
      eyebrow: "BAR & DINING",
      title: "静かな夜を、一皿ずつ。",
      lead: "ゆっくり味わう料理と、お酒に合う小皿をご用意しています。ひとりでも、大切な人とでも。",
      button: { label: "席を予約する", kind: "booking", url: "" },
    }),
    sec("concept", "side", {
      heading: "お店について",
      body: "席数を絞った、小さなお店です。\nお料理は、素材を活かしたシンプルなものを。お酒は、料理に合う◯◯種類ほどを揃えています。\n気取らず、ゆっくり過ごせる夜をお届けします。",
    }),
    sec("price", "list", {
      eyebrow: "MENU",
      heading: "お品書き",
      lead: "仕入れにより、内容が変わることがあります。",
      categories: [
        {
          name: "料理",
          note: "例: 少しずつ、いろいろと",
          rows: [
            { name: "季節の前菜", price: "¥◯,◯◯◯", from: false, unit: "", duration: "", desc: "旬の野菜と魚介を、少しずつ盛り合わせます。", tag: "", photo: null },
            { name: "本日の一皿", price: "¥◯,◯◯◯", from: false, unit: "", duration: "", desc: "その日の仕入れで、内容が変わります。", tag: "", photo: null },
            { name: "締めの一品", price: "¥◯,◯◯◯", from: false, unit: "", duration: "", desc: "お酒のあとに、あたたかいものを。", tag: "", photo: null },
          ],
        },
        {
          name: "ドリンク",
          note: "",
          rows: [
            { name: "ウイスキー", price: "¥◯,◯◯◯", from: true, unit: "", duration: "", desc: "銘柄は、お店でお選びください。", tag: "", photo: null },
            { name: "ワイン(グラス)", price: "¥◯,◯◯◯", from: true, unit: "", duration: "", desc: "赤・白・泡をご用意しています。", tag: "", photo: null },
            { name: "ノンアルコール", price: "¥◯◯◯", from: true, unit: "", duration: "", desc: "お酒が苦手な方にも、一杯ずつていねいに。", tag: "", photo: null },
          ],
        },
      ],
      footnote: "例: 表示は税込です。席料・サービス料の条件は、お店のルールに書き換えてください。",
    }),
    sec("gallery", "scroll", { heading: "お店と料理の写真", lead: "", images: [] }),
    sec("people", "feature", {
      eyebrow: "STAFF",
      heading: "お店の人",
      lead: "",
      items: [
        { name: "店主 ◯◯", role: "バーテンダー・料理人", bio: "◯◯で経験を積み、◯◯◯◯年に開店しました。お客様のお好みを聞きながら、一杯ずつお作りします。", facts: ["経験 ◯◯ 年", "", ""], photo: null, links: [...NO_LINKS] },
      ],
    }),
    sec("news", "list", {
      eyebrow: "NEWS",
      heading: "お知らせ",
      lead: "",
      limit: 3,
      staleDays: 180,
      items: [
        { date: "", title: "例: ◯月の営業日のお知らせ", body: "お休みや営業時間の変更を、ここでお知らせします。日付を入れると、古くなったお知らせは自動で隠れます。", tag: "営業", url: "", image: null },
        { date: "", title: "例: 新しいお酒が入りました", body: "季節のお酒や新しい銘柄を、ここでお知らせします。", tag: "新着", url: "", image: null },
      ],
    }),
    sec("info", "table", {
      eyebrow: "INFO",
      heading: "お店の情報",
      lead: "",
      rows: [
        { label: "席数", value: "◯席(カウンター◯席・テーブル◯席)", kind: "text" },
        { label: "お支払い", value: "例: 現金・クレジットカード・◯◯Pay(お店で使える方法に書き換えてください)", kind: "text" },
        { label: "ご予約", value: "◯名様以上は、◯日前までにご連絡ください", kind: "text" },
      ],
      shopRows: true,
      note: "",
    }),
    sec("contact", "buttons", {
      eyebrow: "CONTACT",
      heading: "ご予約・お問い合わせ",
      lead: "ご希望の方法で、お気軽にご連絡ください。",
      methods: [
        { ref: "auto:booking", label: "", note: "", primary: true },
        { ref: "auto:tel", label: "", note: "受付 ◯:◯◯〜◯:◯◯", primary: false },
      ],
      image: null,
    }),
  ],
};
