// 飲食「モノトーン」: 無彩色で整える、写真が映える静かな一軒(バル・バー・コーヒー・小さなレストランなど)
// 文章の ◯ は、お店の数字・名前・時刻・値段の場所。「例:」で始まる文章は、お店のルールや声の例

import { type LpTemplate, NO_LINKS, templateSection as sec } from "./types";

export const RESTAURANT_MONO: LpTemplate = {
  id: "restaurant-mono",
  industry: "restaurant",
  label: "モノトーン",
  summary: "無彩色で整える、写真が映える静かな一軒",
  tags: ["白黒", "写真主役", "少なめ"],
  design: { style: "minimal", color: { kind: "preset", id: "mono" }, density: "airy", fixedCta: "header" },
  header: { show: "always", style: "bar", tone: "base" },
  headerLinks: ["price", "news", "info", "contact"],
  sampleShop: { name: "サンプルバル", address: "東京都〇〇区〇〇 7-8-9", phone: "03-0000-0000", openMin: 1080, closeMin: 1440, closedWeekdays: [0] },
  sections: [
    sec("hero", "center", {
      eyebrow: "BAR & DINING",
      title: "静かな夜を、一杯と一皿で。",
      lead: "余計なものは置かず、料理とお酒だけを。ゆっくりしていってください。",
      button: { label: "席を予約する", kind: "booking", url: "" },
    }),
    sec("concept", "side", {
      heading: "お店のこと",
      body: "小さな店です。\nカウンターと、いくつかのテーブル。\n料理は少なめに、お酒は選びぬいて。\n話したい夜にも、黙っていたい夜にも。\n灯りは低く、音は小さく。\n一人でも、気兼ねなく座れる席をご用意しています。\nグラスが空いたら、次の一杯をご相談ください。",
    }),
    sec("price", "list", {
      eyebrow: "MENU",
      heading: "メニュー",
      lead: "",
      categories: [
        {
          name: "料理",
          note: "例: 料理名と内容は見本です。",
          rows: [
            { name: "本日の前菜", price: "¥◯,◯◯◯", from: false, unit: "", duration: "", desc: "季節の野菜を、シンプルに。", tag: "", photo: null, photoAlt: "" },
            { name: "◯◯のロースト", price: "¥◯,◯◯◯", from: false, unit: "", duration: "", desc: "◯◯ と香草で、じっくり焼き上げます。", tag: "おすすめ", photo: null, photoAlt: "" },
            { name: "チーズの盛り合わせ", price: "¥◯,◯◯◯", from: false, unit: "", duration: "", desc: "お酒に合わせて、◯種を。", tag: "", photo: null, photoAlt: "" },
          ],
        },
        {
          name: "お酒",
          note: "例: お酒の名前と内容は見本です。",
          rows: [
            { name: "ワイン(グラス)", price: "¥◯,◯◯◯", from: true, unit: "", duration: "", desc: "赤・白・泡を、日替わりでご用意。", tag: "", photo: null, photoAlt: "" },
            { name: "ウイスキー", price: "¥◯,◯◯◯", from: true, unit: "", duration: "", desc: "好みをうかがい、一杯をお選びします。", tag: "", photo: null, photoAlt: "" },
            { name: "ノンアルコール", price: "¥◯◯◯", from: true, unit: "", duration: "", desc: "果実とハーブで、一杯ずつつくります。", tag: "", photo: null, photoAlt: "" },
          ],
        },
      ],
      footnote: "例: 表示は税込です。",
    }),
    sec("gallery", "scroll", { heading: "店内と料理", lead: "", images: [] }),
    sec("people", "feature", {
      eyebrow: "STAFF",
      heading: "お店の人",
      lead: "",
      items: [
        { name: "店主 ◯◯", role: "バーテンダー・料理", bio: "◯◯年、バーで修業。一杯ずつ、静かにお出しします。お酒に詳しくなくても大丈夫です。好みや気分を、ひとことお伝えください。", facts: ["", "", ""], photo: null, photoAlt: "", links: [...NO_LINKS] },
      ],
    }),
    sec("news", "list", {
      eyebrow: "NEWS",
      heading: "お知らせ",
      lead: "",
      limit: 3,
      staleDays: 180,
      items: [
        { date: "", title: "例: 新しいお酒が入りました", body: "◯◯産のワインが入荷しました。", tag: "新着", url: "", image: null, imageAlt: "" },
        { date: "", title: "例: ◯月の休業日のお知らせ", body: "お休みの日を、お知らせします。", tag: "営業", url: "", image: null, imageAlt: "" },
      ],
    }),
    sec("info", "table", {
      eyebrow: "INFO",
      heading: "お店の情報",
      lead: "",
      rows: [
        { label: "席数", value: "◯席(カウンター◯席)", kind: "text" },
        { label: "お支払い", value: "例: 現金・クレジットカード", kind: "text" },
        { label: "チャージ", value: "例: ¥◯◯◯", kind: "text" },
        { label: "ご利用", value: "例: ひとりでも、大人数でも。団体のご相談は、お電話で", kind: "text" },
      ],
      shopRows: true,
      note: "",
    }),
    sec("contact", "buttons", {
      eyebrow: "CONTACT",
      heading: "ご予約",
      lead: "席は、お早めにどうぞ。",
      methods: [
        { ref: "auto:booking", label: "", note: "", primary: true },
        { ref: "auto:tel", label: "", note: "受付 ◯◯:◯◯〜◯◯:◯◯", primary: false },
      ],
      image: null, imageAlt: "",
    }),
  ],
};
