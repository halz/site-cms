// サロン「ポップ」: 太い枠とマーカーで、楽しく見せる遊び心(カラーが得意な美容室向け)
// 文章の ◯ は、お店の数字・名前・時刻に書き換える場所。「例:」で始まる文章は、お店のルールや本物の声に書き換える例

import { type LpTemplate, NO_LINKS, templateSection as sec } from "./types";

export const SALON_POP: LpTemplate = {
  id: "salon-pop",
  industry: "salon",
  label: "ポップ",
  summary: "太い枠とマーカーで、楽しく見せる遊び心",
  tags: ["太い枠", "黄の線", "写真向き"],
  theme: { palette: "rose", font: "sans", motion: "lively", layout: "standard" },
  fixedCta: "side",
  header: { show: "always", style: "float", tone: "accent" },
  headerLinks: ["price", "people", "faq", "contact"],
  design: { style: "pop", color: { kind: "brand", hex: "#e0457b" }, density: "normal", fixedCta: "side" },
  sampleShop: { name: "サンプルカラーラボ", address: "東京都〇〇区〇〇 4-5-6", phone: "03-0000-0000", openMin: 600, closeMin: 1200, closedWeekdays: [3] },
  sections: [
    sec("hero", "center", {
      eyebrow: "HAIR & COLOR",
      title: "かわいいも、かっこいいも、ぜんぶ。",
      lead: "気分が上がるカラーとスタイルを、いっしょに見つけましょう。はじめての方も、気軽に相談してください。",
      button: { label: "ご予約はこちら", kind: "booking", url: "" },
    }),
    sec("concept", "center", {
      heading: "好きを、もっと好きに。",
      body: "「こうなりたい」を、いっしょに描くのが私たちの仕事です。\n流行のカラーも、さりげないイメチェンも、気軽に話してください。\nSNS で見つけた写真を持ってきていただくと、イメージが伝わりやすくなります。",
    }),
    sec("stats", "band", {
      eyebrow: "NUMBERS",
      heading: "ちょっと自慢の数字",
      lead: "◯の部分は、お店の数字に書き換えてください。",
      items: [
        { value: "◯◯◯", unit: "色", label: "カラーの種類", caption: "好みの色が見つかる" },
        { value: "◯◯", unit: "年", label: "営業年数", caption: "◯◯◯◯年に開業" },
        { value: "◯◯◯", unit: "人", label: "年間のご来店", caption: "◯◯◯◯年の実績" },
        { value: "◯", unit: "分", label: "駅からの距離", caption: "歩いてすぐ" },
      ],
    }),
    sec("reasons", "numbered", {
      heading: "選ばれる理由",
      lead: "",
      items: [
        { title: "なりたいを、しっかり聞く", body: "写真やことばで、イメージをうかがいます。似合う色と形を、いっしょに考えます。" },
        { title: "色にこだわる", body: "髪の状態を見ながら、思い通りの色に近づけるための方法をご提案します。" },
        { title: "家でも続けやすい", body: "毎朝のセットのコツや、色もちをよくするお手入れの方法をお伝えします。" },
      ],
    }),
    sec("price", "list", {
      eyebrow: "MENU & PRICE",
      heading: "メニューと料金",
      lead: "料金は目安です。髪の長さや量で変わる場合は、事前にお伝えします。",
      categories: [
        {
          name: "カラー",
          note: "カット・ブロー別(例)",
          rows: [
            { name: "ワンカラー", price: "¥◯,◯◯◯", from: true, unit: "", duration: "約◯分", desc: "髪の長さによって料金が変わります。", tag: "人気", photo: null },
            { name: "ハイライト", price: "¥◯,◯◯◯", from: true, unit: "", duration: "約◯分", desc: "立体感のある、デザインカラーです。", tag: "", photo: null },
            { name: "ブリーチ", price: "¥◯,◯◯◯", from: true, unit: "", duration: "約◯分", desc: "ハイトーンやビビッドな色を入れたい方に。回数はご相談ください。", tag: "", photo: null },
          ],
        },
        {
          name: "カット・ケア",
          note: "",
          rows: [
            { name: "カット", price: "¥◯,◯◯◯", from: false, unit: "", duration: "約◯分", desc: "シャンプー・ブロー込みです(例)。", tag: "", photo: null },
            { name: "トリートメント", price: "¥◯,◯◯◯", from: false, unit: "", duration: "約◯分", desc: "カラーの色もちを助けます。", tag: "", photo: null },
          ],
        },
      ],
      footnote: "例: 表示は税込です。ブリーチの追加料金・キャンセルの条件は、お店のルールに書き換えてください。",
    }),
    sec("gallery", "grid", { heading: "スタイルギャラリー", lead: "", images: [] }),
    sec("people", "cards", {
      eyebrow: "STAFF",
      heading: "スタッフ",
      lead: "あなたのお気に入りを探しにきてください。",
      items: [
        { name: "スタイリスト ◯◯", role: "オーナー", bio: "派手な色から落ち着いた色まで、なんでも相談してください。お客様の「好き」を引き出します。", facts: ["経験 ◯ 年", "得意: ◯◯", ""], photo: null, links: [...NO_LINKS] },
        { name: "スタイリスト ◯◯", role: "カラーリスト", bio: "ハイライトとブリーチが得意です。色の相談は、まず私にどうぞ。", facts: ["経験 ◯ 年", "", ""], photo: null, links: [...NO_LINKS] },
        { name: "スタイリスト ◯◯", role: "スタイリスト", bio: "ショートとボブが得意です。毎日のセットが楽になる形を提案します。", facts: ["経験 ◯ 年", "", ""], photo: null, links: [...NO_LINKS] },
      ],
    }),
    sec("flow", "horizontal", {
      eyebrow: "FLOW",
      heading: "ご来店の流れ",
      lead: "はじめての方も、ゆったり過ごしていただけます。",
      steps: [
        { title: "ご予約", body: "ボタンまたはお電話で、ご希望の日時とメニューをお知らせください。", duration: "", image: null },
        { title: "カウンセリング", body: "なりたいイメージと髪の状態をうかがい、施術内容と料金をご案内します。", duration: "約◯分", image: null },
        { title: "施術", body: "お飲み物をお出ししますので、雑誌や音楽を楽しみながらお過ごしください。", duration: "約◯分", image: null },
        { title: "仕上げ・お会計", body: "お手入れの方法をお伝えします。次回のご来店の目安もご案内します。", duration: "", image: null },
      ],
    }),
    sec("voices", "bubbles", {
      heading: "お客様の声",
      note: "※ 例文です。実際のお客様のご感想に、ご本人の了承を得て書き換えてください。",
      items: [
        { text: "例: 思っていた通りの色になりました。お手入れの方法も教えてもらえて、家でも楽しめています。", name: "◯◯ さん", attribute: "◯◯代・会社員" },
        { text: "例: はじめてのブリーチで不安でしたが、ていねいに説明してもらえて安心でした。", name: "◯◯ さん", attribute: "◯◯代・学生" },
        { text: "例: ショートにするのは勇気がいりましたが、朝のセットが楽になって大満足です。", name: "◯◯ さん", attribute: "◯◯代・主婦" },
      ],
    }),
    sec("faq", "accordion", {
      heading: "よくある質問",
      items: [
        { q: "ブリーチは何回かかりますか？", a: "髪の状態と希望の色によって変わります。カウンセリングで、回数と料金の目安をお伝えします。" },
        { q: "はじめてでも大丈夫ですか？", a: "もちろんです。ご不安なことは、ご予約のときにお知らせください。" },
        { q: "学生の割引はありますか？", a: "例: 学生の方は、◯◯メニューが◯％オフになります。お店のルールに書き換えてください。" },
        { q: "日時の変更やキャンセルはできますか？", a: "例: ◯日前までにご連絡いただければ、無料で変更できます。お店のルールに書き換えてください。" },
      ],
    }),
    sec("news", "cards", {
      eyebrow: "NEWS",
      heading: "お知らせ",
      lead: "",
      limit: 3,
      staleDays: 180,
      items: [
        { date: "", title: "例: ◯月の営業日のお知らせ", body: "お休みや営業時間の変更を、ここでお知らせします。日付を入れると、古くなったお知らせは自動で隠れます。", tag: "営業", url: "", image: null },
        { date: "", title: "例: 新しいカラーメニューのご案内", body: "新しいメニューや期間限定のキャンペーンを、ここでお知らせします。", tag: "新着", url: "", image: null },
        { date: "", title: "例: ご予約が取りやすい時間帯", body: "平日の昼間は、比較的ご予約が取りやすくなっています。", tag: "お得", url: "", image: null },
      ],
    }),
    sec("info", "panel", {
      eyebrow: "INFO",
      heading: "ご利用案内",
      lead: "お越しの前に、知っておきたいことをまとめました。",
      rows: [
        { label: "お支払い", value: "例: 現金・クレジットカード・◯◯Pay(お店で使える方法に書き換えてください)", kind: "text" },
        { label: "駐車場", value: "◯台あり(ない場合は「なし」と書きます)", kind: "text" },
        { label: "ご予約", value: "◯日前までにご連絡いただくと、ご希望の日時をお取りしやすくなります", kind: "text" },
      ],
      shopRows: true,
      note: "",
    }),
    sec("contact", "cards", {
      eyebrow: "CONTACT",
      heading: "ご予約・お問い合わせ",
      lead: "ご希望の方法で、お気軽にご連絡ください。",
      methods: [
        { ref: "auto:booking", label: "", note: "", primary: true },
        { ref: "auto:tel", label: "", note: "受付 ◯:◯◯〜◯:◯◯", primary: false },
        { ref: "auto:instagram", label: "", note: "DM でのご相談もどうぞ", primary: false },
      ],
      image: null,
    }),
  ],
};
