// 飲食「グレージュ」: グレージュの落ち着いた、文字のメニュー向き(カフェ・ビストロ・洋食・食堂など)
// 文章の ◯ は、お店の数字・名前・時刻・値段の場所。「例:」で始まる文章は、お店のルールや声の例

import { type LpTemplate, NO_LINKS, templateSection as sec } from "./types";

export const RESTAURANT_GREIGE: LpTemplate = {
  id: "restaurant-greige",
  industry: "restaurant",
  label: "グレージュ",
  summary: "グレージュの落ち着いた、文字のメニュー向き",
  tags: ["文字メニュー", "落ち着き", "生成り"],
  design: { style: "natural", color: { kind: "brand", hex: "#8a7560" }, density: "normal", fixedCta: "bottom" },
  header: { show: "always", style: "bar", tone: "base" },
  headerLinks: ["price", "people", "faq", "info"],
  sampleShop: { name: "サンプル食堂", address: "東京都〇〇区〇〇 3-5-7", phone: "03-0000-0000", openMin: 660, closeMin: 1260, closedWeekdays: [3] },
  sections: [
    sec("hero", "center", {
      eyebrow: "NEIGHBORHOOD TABLE",
      title: "やわらかな時間と、ていねいな一皿。",
      lead: "ゆっくり過ごせる席と、毎日つくる家庭の味を少しだけ丁寧にした料理をご用意しています。",
      button: { label: "席を予約する", kind: "booking", url: "" },
    }),
    sec("concept", "center", {
      heading: "お店のこと",
      body: "特別な日でなくても、ふらりと立ち寄れる場所でありたい。\nそんな思いから、気取らない料理と、くつろげる席をととのえました。\n素材はなるべく ◯◯ から。味つけはやさしく、食べ終えたあとに、ほっとできるように。",
    }),
    sec("reasons", "cards", {
      eyebrow: "POINT",
      heading: "こんなお店です",
      lead: "",
      items: [
        { title: "毎日つくる", body: "ソースも、スープも、◯◯ も、店で毎日仕込んでいます。" },
        { title: "食材のこだわり", body: "野菜や卵は、◯◯ から届くものを中心に使っています。" },
        { title: "ひとりでも気軽に", body: "カウンターが ◯ 席あり、ひとりのお客様も気軽にお過ごしいただけます。" },
      ],
    }),
    sec("price", "list", {
      eyebrow: "MENU",
      heading: "メニュー",
      lead: "仕入れにより、内容が変わることがあります。",
      categories: [
        {
          name: "ランチ",
          note: "例: ◯◯:◯◯〜◯◯:◯◯・サラダとスープ付き",
          rows: [
            { name: "日替わりプレート", price: "¥◯,◯◯◯", from: false, unit: "", duration: "", desc: "その日のメインに、副菜を添えて。", tag: "おすすめ", photo: null, photoAlt: "" },
            { name: "◯◯のハンバーグ", price: "¥◯,◯◯◯", from: false, unit: "", duration: "", desc: "◯◯ の肉を、じっくり焼き上げました。", tag: "", photo: null, photoAlt: "" },
            { name: "季節のパスタ", price: "¥◯,◯◯◯", from: false, unit: "", duration: "", desc: "旬の野菜をたっぷりと。", tag: "", photo: null, photoAlt: "" },
          ],
        },
        {
          name: "ディナー",
          note: "例: 料理名と内容は見本です。",
          rows: [
            { name: "◯◯の煮込み", price: "¥◯,◯◯◯", from: false, unit: "", duration: "", desc: "時間をかけて煮込んだ、やわらかな一皿。", tag: "", photo: null, photoAlt: "" },
            { name: "旬の魚のソテー", price: "¥◯,◯◯◯", from: false, unit: "", duration: "", desc: "その日届いた魚を、香ばしく。", tag: "", photo: null, photoAlt: "" },
            { name: "ディナーコース", price: "¥◯,◯◯◯", from: false, unit: "", duration: "", desc: "前菜からデザートまで、全◯品。", tag: "", photo: null, photoAlt: "" },
          ],
        },
        {
          name: "デザート・ドリンク",
          note: "例: 名前と内容は見本です。",
          rows: [
            { name: "手づくりプリン", price: "¥◯◯◯", from: false, unit: "", duration: "", desc: "かためで、やさしい甘さです。", tag: "", photo: null, photoAlt: "" },
            { name: "コーヒー・紅茶", price: "¥◯◯◯", from: false, unit: "", duration: "", desc: "例: おかわりもできます。", tag: "", photo: null, photoAlt: "" },
          ],
        },
      ],
      footnote: "例: 表示は税込です。",
    }),
    sec("gallery", "grid", { heading: "お店と料理の写真", lead: "", images: [] }),
    sec("people", "cards", {
      eyebrow: "STAFF",
      heading: "お店の人",
      lead: "いつもの顔で、お迎えします。",
      items: [
        { name: "店主 ◯◯", role: "料理担当", bio: "◯◯年、洋食店で修業。毎日の仕込みを楽しんでいます。", facts: ["", "", ""], photo: null, photoAlt: "", links: [...NO_LINKS] },
        { name: "ホール ◯◯", role: "接客担当", bio: "お席のご案内と、飲み物をお出ししています。", facts: ["", "", ""], photo: null, photoAlt: "", links: [...NO_LINKS] },
        { name: "パティシエ ◯◯", role: "デザート担当", bio: "◯◯ を、ていねいに焼いています。", facts: ["", "", ""], photo: null, photoAlt: "", links: [...NO_LINKS] },
      ],
    }),
    sec("voices", "cards", {
      heading: "お客様の声",
      note: "例: ご来店のお客様からいただいた、ご感想です。",
      items: [
        { text: "例: ゆっくりできて、食事のあとも居心地がよく、つい長居してしまいます。", name: "◯◯ 様", attribute: "例: 近所の方" },
        { text: "例: ハンバーグがやさしい味で、毎週のように通っています。", name: "◯◯ 様", attribute: "例: ご家族連れ" },
        { text: "例: 一人でも入りやすく、仕事帰りの楽しみになりました。", name: "◯◯ 様", attribute: "例: 会社帰りの方" },
      ],
    }),
    sec("faq", "accordion", {
      heading: "よくある質問",
      items: [
        { q: "予約はできますか？", a: "例: はい、お電話か予約ボタンから承ります。席に空きがあれば、当日のご来店も歓迎です。" },
        { q: "お子様連れでもよいですか？", a: "例: お子様用の椅子と食器をご用意しています。お気軽にお越しください。" },
        { q: "アレルギーに対応できますか？", a: "例: ご予約のときか、ご注文の前にお知らせください。できる範囲で対応します。" },
        { q: "持ち帰りはできますか？", a: "例: 一部のメニューは、お持ち帰りいただけます。" },
      ],
    }),
    sec("news", "list", {
      eyebrow: "NEWS",
      heading: "お知らせ",
      lead: "",
      limit: 3,
      staleDays: 180,
      items: [
        { date: "", title: "例: 秋の新メニューが始まります", body: "旬の食材を使った新しい料理をご用意しました。", tag: "新着", url: "", image: null, imageAlt: "" },
        { date: "", title: "例: ◯月の休業日のお知らせ", body: "お休みの日を、お知らせします。", tag: "営業", url: "", image: null, imageAlt: "" },
        { date: "", title: "例: ランチの時間が変わります", body: "ランチの提供時間をお知らせします。", tag: "営業", url: "", image: null, imageAlt: "" },
      ],
    }),
    sec("info", "panel", {
      eyebrow: "INFO",
      heading: "お店の情報",
      lead: "",
      rows: [
        { label: "席数", value: "◯席(カウンター◯席)", kind: "text" },
        { label: "お支払い", value: "例: 現金・クレジットカード・◯◯Pay", kind: "text" },
        { label: "お席のご予約", value: "◯名様から承ります", kind: "text" },
      ],
      shopRows: true,
      note: "",
    }),
    sec("contact", "buttons", {
      eyebrow: "CONTACT",
      heading: "ご予約・お問い合わせ",
      lead: "席のご予約は、お電話か予約ボタンから。",
      methods: [
        { ref: "auto:booking", label: "", note: "", primary: true },
        { ref: "auto:tel", label: "", note: "受付 ◯◯:◯◯〜◯◯:◯◯", primary: false },
      ],
      image: null, imageAlt: "",
    }),
  ],
};
