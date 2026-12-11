// サロン「ナチュラル」: 生成りとやわらかい明朝の、やさしい雰囲気
// 文章の ◯ は、お店の数字・名前・時刻の場所。「例:」で始まる文章は、お店のルールの例

import { type LpTemplate, NO_LINKS, templateSection as sec } from "./types";

export const SALON_NATURAL: LpTemplate = {
  id: "salon-natural",
  industry: "salon",
  label: "ナチュラル",
  summary: "生成りとやわらかい明朝の、やさしい雰囲気",
  tags: ["明朝", "生成り", "丸み"],
  design: { style: "natural", color: { kind: "preset", id: "linen" }, density: "normal", fixedCta: "bottom" },
  header: { show: "hero", style: "bar", tone: "base" },
  headerLinks: ["price", "people", "faq", "contact"],
  sampleShop: { name: "サンプルヘアサロン", address: "東京都〇〇区〇〇 1-2-3", phone: "03-0000-0000", openMin: 600, closeMin: 1140, closedWeekdays: [2] },
  sections: [
    sec("hero", "center", {
      eyebrow: "NATURAL HAIR SALON",
      title: "ふだんの髪を、すこし好きになる。",
      lead: "毎日のお手入れが楽になる、やさしいヘアスタイルをご提案します。",
      button: { label: "ご予約はこちら", kind: "booking", url: "" },
    }),
    sec("stats", "row", {
      eyebrow: "ABOUT US",
      heading: "数字で見る、わたしたちのサロン",
      lead: "",
      items: [
        { value: "◯", unit: "年", label: "地域で営業", caption: "" },
        { value: "◯", unit: "名", label: "スタッフ", caption: "" },
        { value: "◯", unit: "席", label: "ゆったりした座席", caption: "" },
      ],
      image: null,
    }),
    sec("concept", "center", {
      eyebrow: "CONCEPT",
      heading: "髪も気持ちも、ほっとする場所",
      body: "やさしい色合いの店内で、お茶を飲みながらゆっくりお話しします。\n流行よりも、あなたの髪と暮らしに合うスタイルを。\nお家に帰ってからも、自分で整えやすい仕上がりを大切にしています。",
    }),
    sec("price", "columns", {
      eyebrow: "MENU & PRICE",
      heading: "メニューと料金",
      lead: "料金は目安です。髪の長さや量により前後することがあります。",
      categories: [
        {
          name: "カット",
          note: "",
          rows: [
            { name: "カット", price: "¥◯,◯◯◯", from: false, unit: "", duration: "約◯分", desc: "お悩みを聞いて、扱いやすい形に整えます。", tag: "人気", photo: null, photoAlt: "" },
            { name: "前髪カット", price: "¥◯,◯◯◯", from: false, unit: "", duration: "約◯分", desc: "伸びてきたときの、ちょっとした調整に。", tag: "", photo: null, photoAlt: "" },
          ],
        },
        {
          name: "カラー",
          note: "",
          rows: [
            { name: "カラー", price: "¥◯,◯◯◯", from: false, unit: "", duration: "約◯分", desc: "やわらかな色合いで、肌なじみよく仕上げます。", tag: "", photo: null, photoAlt: "" },
            { name: "ハーブカラー", price: "¥◯,◯◯◯", from: true, unit: "", duration: "約◯分", desc: "頭皮にやさしい植物由来の染料で、自然なつやを出します。", tag: "", photo: null, photoAlt: "" },
          ],
        },
        {
          name: "ケア",
          note: "",
          rows: [
            { name: "トリートメント", price: "¥◯,◯◯◯", from: false, unit: "", duration: "約◯分", desc: "乾燥やパサつきが気になる方に。", tag: "", photo: null, photoAlt: "" },
            { name: "ヘッドスパ", price: "¥◯,◯◯◯", from: false, unit: "", duration: "約◯分", desc: "香りを選んで、ゆっくり頭をほぐします。", tag: "", photo: null, photoAlt: "" },
          ],
        },
      ],
      taxLabel: "none",
      footnote: "例: 表示は税込です。",
    }),
    sec("reasons", "cards", {
      eyebrow: "REASON",
      heading: "選ばれる理由",
      lead: "",
      items: [
        { title: "ていねいなカウンセリング", body: "ご希望だけでなく、普段のお手入れや朝の支度も聞いて、無理のない形をご提案します。" },
        { title: "髪にやさしい薬剤選び", body: "髪と頭皮の状態を見ながら、負担の少ない方法をお選びします。" },
        { title: "ご自宅で再現しやすい仕上がり", body: "乾かし方やスタイリングのコツを、その場でお伝えします。" },
      ],
    }),
    sec("people", "cards", {
      eyebrow: "STAFF",
      heading: "スタッフ紹介",
      lead: "",
      items: [
        { name: "オーナー ◯◯", role: "オーナー・スタイリスト", bio: "やわらかい雰囲気の髪が得意です。気になることは、何でもお話しください。", facts: ["経験 ◯ 年", "得意: ◯◯", ""], photo: null, photoAlt: "", links: [...NO_LINKS] },
        { name: "スタイリスト ◯◯", role: "スタイリスト", bio: "ショートからボブまで、動きのあるカットを心がけています。", facts: ["経験 ◯ 年", "", ""], photo: null, photoAlt: "", links: [...NO_LINKS] },
        { name: "アシスタント ◯◯", role: "アシスタント", bio: "シャンプーとお見送りを担当します。笑顔でお迎えします。", facts: ["", "", ""], photo: null, photoAlt: "", links: [...NO_LINKS] },
      ],
    }),
    sec("gallery", "grid", { heading: "スタイルギャラリー", lead: "", images: [] }),
    sec("flow", "horizontal", {
      eyebrow: "FLOW",
      heading: "ご来店の流れ",
      lead: "",
      steps: [
        { title: "ご予約", body: "ボタンやお電話で、ご希望の日時をお知らせください。", duration: "", image: null, imageAlt: "" },
        { title: "カウンセリング", body: "お悩みやお好みを、ゆっくりうかがいます。", duration: "約◯分", image: null, imageAlt: "" },
        { title: "施術", body: "お茶をお出ししながら、ていねいに進めます。", duration: "約◯分", image: null, imageAlt: "" },
        { title: "お見送り", body: "お手入れのコツをお伝えして、次回の目安をご案内します。", duration: "", image: null, imageAlt: "" },
      ],
    }),
    sec("voices", "cards", {
      eyebrow: "VOICE",
      heading: "お客様の声",
      note: "例: ご感想は、お客様のご了承を得て掲載しています。",
      items: [
        { text: "例: 朝のスタイリングが短くなりました。話しやすい雰囲気で、落ち着いて過ごせます。", name: "◯◯様", attribute: "◯代・会社員" },
        { text: "例: 髪の悩みを、笑わずに聞いてくれました。毎回、相談してから決められるのが安心です。", name: "◯◯様", attribute: "◯代・主婦" },
        { text: "例: お茶の香りに癒やされます。仕上がりも自然で、周りから褒められました。", name: "◯◯様", attribute: "◯代・学生" },
      ],
    }),
    sec("faq", "accordion", {
      heading: "よくある質問",
      items: [
        { q: "はじめてでも行きやすいですか？", a: "はい。はじめての方が多く、お話をうかがってから進めますのでご安心ください。" },
        { q: "お子様連れでも大丈夫ですか？", a: "例: お子様連れも歓迎です。ご予約のときにお知らせください。" },
        { q: "予約の変更はできますか？", a: "例: ◯日前までにご連絡いただければ、変更できます。" },
        { q: "支払い方法を教えてください。", a: "例: 現金・クレジットカード・◯◯Pay に対応しています。" },
      ],
    }),
    sec("notes", "cards", {
      eyebrow: "NOTICE",
      heading: "ご利用にあたって",
      lead: "",
      items: [
        { title: "キャンセルについて", body: "例: ご予約の◯日前を過ぎてからキャンセルされる場合は、お電話でご連絡をお願いします。", important: true },
        { title: "遅れてのご来店", body: "例: ◯分以上遅れる場合は、お電話でお知らせください。", important: false },
        { title: "ペットのお連れ", body: "例: 衛生のため、ご遠慮いただいております。", important: false },
      ],
    }),
    sec("news", "list", {
      eyebrow: "NEWS",
      heading: "お知らせ",
      lead: "",
      limit: 3,
      staleDays: 0,
      items: [
        { date: "", title: "例: 春の新メニューをはじめます", body: "例: 季節のヘアケアを、期間限定でご用意しました。", tag: "お知らせ", url: "", image: null, imageAlt: "" },
        { date: "", title: "例: 営業時間のお知らせ", body: "例: ◯月◯日は、お休みをいただきます。", tag: "営業", url: "", image: null, imageAlt: "" },
      ],
    }),
    sec("info", "panel", {
      eyebrow: "INFO",
      heading: "店舗情報",
      lead: "",
      rows: [
        { label: "お支払い", value: "例: 現金・クレジットカード・◯◯Pay", kind: "text" },
        { label: "駐車場", value: "例: ◯台あり", kind: "text" },
      ],
      shopRows: true,
      note: "",
    }),
    sec("contact", "cards", {
      eyebrow: "CONTACT",
      heading: "ご予約・お問い合わせ",
      lead: "お気軽にご連絡ください。",
      methods: [
        { ref: "auto:booking", label: "", note: "", primary: true },
        { ref: "auto:tel", label: "", note: "受付 ◯:◯◯〜◯:◯◯", primary: false },
        { ref: "auto:instagram", label: "", note: "スタイルの写真を見られます", primary: false },
      ],
      image: null, imageAlt: "",
    }),
  ],
};
