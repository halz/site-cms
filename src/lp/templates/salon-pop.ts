// サロン「ポップ」: 太い枠とマーカーで、楽しく見せる遊び心
// 文章の ◯ は、お店の数字・名前・時刻の場所。「例:」で始まる文章は、お店のルールの例

import { type LpTemplate, NO_LINKS, templateSection as sec } from "./types";

export const SALON_POP: LpTemplate = {
  id: "salon-pop",
  industry: "salon",
  label: "ポップ",
  summary: "太い枠とマーカーで、楽しく見せる遊び心",
  tags: ["太い枠", "黄の線", "写真向き"],
  design: { style: "pop", color: { kind: "brand", hex: "#e0457b" }, density: "normal", fixedCta: "side" },
  header: { show: "always", style: "float", tone: "accent" },
  headerLinks: ["price", "people", "faq", "contact"],
  sampleShop: { name: "サンプルカラーラボ", address: "東京都〇〇区〇〇 4-5-6", phone: "03-0000-0000", openMin: 600, closeMin: 1200, closedWeekdays: [3] },
  sections: [
    sec("hero", "center", {
      eyebrow: "COLOR & CUT",
      title: "なりたい色、いっしょに見つけよう！",
      lead: "ハイトーンも、ポイントカラーも。好きを楽しむヘアサロンです。",
      button: { label: "ご予約はこちら", kind: "booking", url: "" },
    }),
    sec("concept", "center", {
      eyebrow: "CONCEPT",
      heading: "髪で遊ぶ、もっと気軽に",
      body: "「こんな色にしたい」を、まず聞かせてください。\n似合う色の提案から、色持ちのお手入れまで、全部おまかせ。\n鏡の前で、わくわくする時間をお届けします。",
    }),
    sec("stats", "band", {
      eyebrow: "",
      heading: "",
      lead: "",
      items: [
        { value: "◯", unit: "年", label: "営業", caption: "" },
        { value: "◯", unit: "名", label: "スタッフ", caption: "" },
        { value: "◯", unit: "色", label: "カラー剤の種類", caption: "" },
      ],
      image: null,
    }),
    sec("reasons", "numbered", {
      eyebrow: "REASON",
      heading: "選ばれる理由",
      lead: "",
      items: [
        { title: "色の相談がしやすい", body: "好きな色の写真を見せてもらえれば、実現の仕方を一緒に考えます。" },
        { title: "ダメージへの工夫", body: "髪の状態を見て、色を入れる順番や薬剤をひとつずつ選びます。◯◯ で、ダメージを抑えます。" },
        { title: "色持ちのお手入れ付き", body: "帰ってからのシャンプーや保湿の方法を、その場でお伝えします。" },
      ],
    }),
    sec("price", "columns", {
      eyebrow: "MENU & PRICE",
      heading: "メニューと料金",
      lead: "料金は目安です。髪の長さや色の入り方により前後します。",
      categories: [
        {
          name: "カラー",
          note: "",
          rows: [
            { name: "カラー", price: "¥◯,◯◯◯", from: false, unit: "", duration: "約◯分", desc: "ベーシックな色味を、きれいに入れます。", tag: "", photo: null, photoAlt: "" },
            { name: "ブリーチカラー", price: "¥◯,◯◯◯", from: true, unit: "", duration: "約◯分", desc: "ハイトーンやビビッドな色に。", tag: "おすすめ", photo: null, photoAlt: "" },
            { name: "インナーカラー", price: "¥◯,◯◯◯", from: false, unit: "", duration: "約◯分", desc: "見えにくい内側に、さりげなく遊び心を。", tag: "", photo: null, photoAlt: "" },
          ],
        },
        {
          name: "カット",
          note: "",
          rows: [
            { name: "カット", price: "¥◯,◯◯◯", from: false, unit: "", duration: "約◯分", desc: "色が映えるシルエットに整えます。", tag: "", photo: null, photoAlt: "" },
            { name: "前髪カット", price: "¥◯,◯◯◯", from: false, unit: "", duration: "約◯分", desc: "気分を変えたいときに気軽にどうぞ。", tag: "", photo: null, photoAlt: "" },
          ],
        },
        {
          name: "ケア",
          note: "",
          rows: [
            { name: "カラー用トリートメント", price: "¥◯,◯◯◯", from: false, unit: "", duration: "約◯分", desc: "◯◯ を使い、色持ちとつやを助けます。", tag: "", photo: null, photoAlt: "" },
          ],
        },
      ],
      taxLabel: "none",
      footnote: "例: 表示は税込です。",
    }),
    sec("gallery", "grid", { heading: "スタイルギャラリー", lead: "", images: [] }),
    sec("people", "cards", {
      eyebrow: "STAFF",
      heading: "スタッフ",
      lead: "",
      items: [
        { name: "オーナー ◯◯", role: "オーナー・カラリスト", bio: "派手な色から落ち着いた色まで、似合う色を一緒に探します。", facts: ["経験 ◯ 年", "得意: ◯◯", ""], photo: null, photoAlt: "", links: [...NO_LINKS] },
        { name: "スタイリスト ◯◯", role: "スタイリスト", bio: "ボブとショートの、遊びのあるカットが得意です。", facts: ["経験 ◯ 年", "", ""], photo: null, photoAlt: "", links: [...NO_LINKS] },
        { name: "アシスタント ◯◯", role: "アシスタント", bio: "シャンプーと、お客様との会話を担当しています。", facts: ["", "", ""], photo: null, photoAlt: "", links: [...NO_LINKS] },
      ],
    }),
    sec("flow", "photo", {
      eyebrow: "FLOW",
      heading: "ご来店の流れ",
      lead: "",
      steps: [
        { title: "ご予約", body: "ボタンまたはお電話で、日時と気になるメニューを教えてください。", duration: "", image: null, imageAlt: "" },
        { title: "相談", body: "なりたい色や雰囲気の写真を、見せてください。", duration: "約◯分", image: null, imageAlt: "" },
        { title: "施術", body: "色を入れて、時間をおきます。雑誌やドリンクでくつろいでください。", duration: "約◯分", image: null, imageAlt: "" },
        { title: "仕上げ", body: "スタイリングのコツと、色持ちのお手入れをお伝えします。", duration: "", image: null, imageAlt: "" },
      ],
    }),
    sec("voices", "bubbles", {
      eyebrow: "VOICE",
      heading: "お客様の声",
      note: "例: ご感想は、お客様のご了承を得て掲載しています。",
      items: [
        { text: "例: 写真を見せたら、すぐに色を決めてくれました。思った通りの仕上がりでうれしいです！", name: "◯◯様", attribute: "◯代・学生" },
        { text: "例: ダメージが心配でしたが、毎回ていねいに説明してくれるので安心です。", name: "◯◯様", attribute: "◯代・会社員" },
        { text: "例: スタッフさんがみんな明るくて、通うのが楽しみになりました。", name: "◯◯様", attribute: "◯代・販売員" },
      ],
    }),
    sec("faq", "accordion", {
      heading: "よくある質問",
      items: [
        { q: "ブリーチはダメージが心配です。", a: "髪の状態を見てから、無理のない方法をご提案します。まずは相談だけでも大丈夫です。" },
        { q: "学生でも利用できますか？", a: "例: 学生の方向けの割引を、期間限定でご用意しています。" },
        { q: "予約の変更はできますか？", a: "例: ◯日前までにご連絡いただければ、変更できます。" },
        { q: "支払い方法を教えてください。", a: "例: 現金・クレジットカード・◯◯Pay に対応しています。" },
      ],
    }),
    sec("news", "cards", {
      eyebrow: "NEWS",
      heading: "お知らせ",
      lead: "",
      limit: 3,
      staleDays: 0,
      items: [
        { date: "", title: "例: 新色が入りました", body: "例: 春にぴったりの新しい色を、◯種類そろえています。", tag: "お知らせ", url: "", image: null, imageAlt: "" },
        { date: "", title: "例: 学生応援キャンペーン", body: "例: ◯月◯日まで、学生の方はカラーがお得になります。", tag: "キャンペーン", url: "", image: null, imageAlt: "" },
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
      lead: "気軽に連絡してね！",
      methods: [
        { ref: "auto:booking", label: "", note: "", primary: true },
        { ref: "auto:tel", label: "", note: "受付 ◯:◯◯〜◯:◯◯", primary: false },
        { ref: "auto:instagram", label: "", note: "新しいスタイルを毎日更新", primary: false },
      ],
      image: null, imageAlt: "",
    }),
  ],
};
