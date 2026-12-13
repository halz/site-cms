// サロン「軽やか」: 白とくすみ色の、抜け感のある軽やかさ
// 文章の ◯ は、お店の数字・名前・時刻の場所。「例:」で始まる文章は、お店のルールの例

import { type LpTemplate, NO_LINKS, templateSection as sec } from "./types";

export const SALON_AIRY: LpTemplate = {
  id: "salon-airy",
  industry: "salon",
  label: "軽やか",
  summary: "白とくすみ色の、抜け感のある軽やかさ",
  tags: ["淡い緑", "軽やか", "余白広め"],
  design: { style: "minimal", color: { kind: "preset", id: "sage" }, density: "airy", fixedCta: "bottom" },
  header: { show: "up", style: "float", tone: "glass" },
  headerLinks: ["price", "people", "faq", "contact"],
  sampleShop: { name: "サンプルヘアサロン", address: "東京都〇〇区〇〇 1-2-3", phone: "03-0000-0000", openMin: 600, closeMin: 1140, closedWeekdays: [2] },
  sections: [
    sec("hero", "center", {
      eyebrow: "HAIR SALON",
      title: "軽く、風のように。",
      lead: "ふんわり動く、軽やかな髪をつくります。",
      button: { label: "ご予約はこちら", kind: "booking", url: "" },
    }),
    sec("stats", "band", {
      eyebrow: "",
      heading: "",
      lead: "",
      items: [
        { value: "◯", unit: "年", label: "営業", caption: "" },
        { value: "◯", unit: "名", label: "スタッフ", caption: "" },
        { value: "◯", unit: "席", label: "座席", caption: "" },
      ],
      image: null,
    }),
    sec("concept", "side", {
      eyebrow: "CONCEPT",
      heading: "軽やかな毎日へ",
      body: "重たさを減らして、動きを出す。\n白と淡い緑のやわらかな店内で、気軽にお過ごしください。\n帰り道の足取りが、すこし軽くなるように。",
    }),
    sec("price", "columns", {
      eyebrow: "MENU & PRICE",
      heading: "メニューと料金",
      lead: "料金は目安です。髪の長さや量により前後します。",
      categories: [
        {
          name: "カット",
          note: "",
          rows: [
            { name: "カット", price: "¥◯,◯◯◯", from: false, unit: "", duration: "約◯分", desc: "動きの出やすい、軽い形に整えます。", tag: "", photo: null, photoAlt: "" },
            { name: "カット + 眉整え", price: "¥◯,◯◯◯", from: false, unit: "", duration: "約◯分", desc: "顔まわりの印象を、まとめて整えます。", tag: "", photo: null, photoAlt: "" },
          ],
        },
        {
          name: "カラー",
          note: "",
          rows: [
            { name: "透明感カラー", price: "¥◯,◯◯◯", from: false, unit: "", duration: "約◯分", desc: "◯◯ 系の、くすみのある色合いに。", tag: "おすすめ", photo: null, photoAlt: "" },
            { name: "ハイライト", price: "¥◯,◯◯◯", from: true, unit: "", duration: "約◯分", desc: "ふんわりと立体感を出します。", tag: "", photo: null, photoAlt: "" },
          ],
        },
        {
          name: "ケア",
          note: "",
          rows: [
            { name: "トリートメント", price: "¥◯,◯◯◯", from: false, unit: "", duration: "約◯分", desc: "◯◯ を使い、手ざわりを整えます。", tag: "", photo: null, photoAlt: "" },
            { name: "ヘッドスパ", price: "¥◯,◯◯◯", from: false, unit: "", duration: "約◯分", desc: "頭まわりを、気持ちよくほぐします。", tag: "", photo: null, photoAlt: "" },
          ],
        },
      ],
      taxLabel: "none",
      footnote: "例: 表示は税込です。",
    }),
    sec("gallery", "scroll", { heading: "スタイルギャラリー", lead: "", images: [] }),
    sec("people", "list", {
      eyebrow: "STAFF",
      heading: "スタッフ",
      lead: "",
      items: [
        { name: "オーナー ◯◯", role: "オーナー・スタイリスト", bio: "軽やかな動きのあるスタイルが好きです。お気軽にご相談ください。", facts: ["", "", ""], photo: null, photoAlt: "", links: [...NO_LINKS] },
        { name: "スタイリスト ◯◯", role: "スタイリスト", bio: "透明感のあるカラーを得意としています。", facts: ["", "", ""], photo: null, photoAlt: "", links: [...NO_LINKS] },
        { name: "アシスタント ◯◯", role: "アシスタント", bio: "シャンプーを担当します。気軽に声をかけてください。", facts: ["", "", ""], photo: null, photoAlt: "", links: [...NO_LINKS] },
      ],
    }),
    sec("flow", "vertical", {
      eyebrow: "FLOW",
      heading: "ご来店の流れ",
      lead: "",
      steps: [
        { title: "ご予約", body: "ボタンまたはお電話で、日時をお知らせください。", duration: "", image: null, imageAlt: "" },
        { title: "カウンセリング", body: "気になるところと、なりたい雰囲気をうかがいます。", duration: "約◯分", image: null, imageAlt: "" },
        { title: "施術", body: "ドリンクをお出しします。気楽にお過ごしください。", duration: "約◯分", image: null, imageAlt: "" },
        { title: "お見送り", body: "お家でのお手入れを、簡単にお伝えします。", duration: "", image: null, imageAlt: "" },
      ],
    }),
    sec("faq", "list", {
      heading: "よくある質問",
      items: [
        { q: "はじめてでも大丈夫ですか？", a: "はい。気軽にお越しください。お話をうかがってから進めます。" },
        { q: "予約の変更はできますか？", a: "例: ◯日前までにご連絡いただければ、変更できます。" },
        { q: "支払い方法を教えてください。", a: "例: 現金・クレジットカード・◯◯Pay に対応しています。" },
      ],
    }),
    sec("info", "columns", {
      eyebrow: "INFO",
      heading: "店舗情報",
      lead: "",
      rows: [
        { label: "お支払い", value: "例: 現金・クレジットカード・◯◯Pay", kind: "text" },
        { label: "駐車場", value: "例: ◯台あり", kind: "text" },
        { label: "ご予約", value: "例: ネットとお電話で受け付けています", kind: "text" },
      ],
      shopRows: true,
      note: "",
    }),
    sec("contact", "split", {
      eyebrow: "CONTACT",
      heading: "ご予約・お問い合わせ",
      lead: "お気軽にご連絡ください。",
      methods: [
        { ref: "auto:booking", label: "", note: "", primary: true },
        { ref: "auto:tel", label: "", note: "受付 ◯:◯◯〜◯:◯◯", primary: false },
      ],
      image: null, imageAlt: "",
    }),
  ],
};
