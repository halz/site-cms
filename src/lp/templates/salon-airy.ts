// サロン「軽やか」: 白とくすみ色の、抜け感のある軽やかさ(美容室向け)
// 文章の ◯ は、お店の数字・名前・時刻に書き換える場所。「例:」で始まる文章は、お店のルールに書き換える例

import { type LpTemplate, NO_LINKS, templateSection as sec } from "./types";

export const SALON_AIRY: LpTemplate = {
  id: "salon-airy",
  industry: "salon",
  label: "軽やか",
  summary: "白とくすみ色の、抜け感のある軽やかさ",
  tags: ["淡い緑", "軽やか", "余白広め"],
  theme: { palette: "sage", font: "sans", motion: "subtle", layout: "standard" },
  fixedCta: "bottom",
  header: { show: "hero", style: "bar", tone: "glass" },
  headerLinks: ["price", "people", "faq", "contact"],
  design: { style: "minimal", color: { kind: "preset", id: "sage" }, density: "airy", fixedCta: "bottom" },
  sampleShop: { name: "サンプルヘアサロン", address: "東京都〇〇区〇〇 1-2-3", phone: "03-0000-0000", openMin: 600, closeMin: 1140, closedWeekdays: [2] },
  sections: [
    sec("hero", "center", {
      eyebrow: "HAIR SALON",
      title: "自然体のあなたに、似合うを。",
      lead: "やわらかな光と余白のあるサロンで、髪のことをゆっくり相談できます。はじめての方も、どうぞ気軽にお越しください。",
      button: { label: "ご予約はこちら", kind: "booking", url: "" },
    }),
    sec("stats", "band", {
      eyebrow: "NUMBERS",
      heading: "数字で見るサロン",
      lead: "お店のことを、数字でご紹介します。◯の部分は、お店の内容に書き換えてください。",
      items: [
        { value: "◯◯", unit: "年", label: "営業年数", caption: "◯◯◯◯年に開業" },
        { value: "◯", unit: "席", label: "セット面の数", caption: "ゆったりした間隔" },
        { value: "◯◯◯", unit: "人", label: "年間のご来店", caption: "◯◯◯◯年の実績" },
      ],
    }),
    sec("concept", "side", {
      heading: "私たちが大切にしていること",
      body: "髪は、毎日の気分を左右するもの。だからこそ、流行よりも「あなたらしさ」を大切にしています。\nカウンセリングにたっぷり時間をとり、髪質・お悩み・暮らし方をうかがってから、無理のない提案をします。\nお手入れしやすく、朝のスタイリングが楽になる。そんな仕上がりを目指します。",
    }),
    sec("price", "columns", {
      eyebrow: "MENU & PRICE",
      heading: "メニューと料金",
      lead: "料金は目安です。髪の長さや量で変わる場合は、事前にお伝えします。",
      categories: [
        {
          name: "カット",
          note: "シャンプー・ブロー込み(例)",
          rows: [
            { name: "カット", price: "¥◯,◯◯◯", from: false, unit: "", duration: "約◯分", desc: "髪質と骨格に合わせて、扱いやすく整えます。", tag: "", photo: null },
            { name: "前髪カット", price: "¥◯◯◯", from: false, unit: "", duration: "約◯分", desc: "伸びたときの調整に。ご来店のたびに気軽にどうぞ。", tag: "", photo: null },
          ],
        },
        {
          name: "カラー",
          note: "",
          rows: [
            { name: "リタッチカラー", price: "¥◯,◯◯◯", from: false, unit: "", duration: "約◯分", desc: "根元の伸びた部分だけを染めます。", tag: "", photo: null },
            { name: "フルカラー", price: "¥◯,◯◯◯", from: true, unit: "", duration: "約◯分", desc: "髪の長さで料金が変わります。くすみ色もご相談ください。", tag: "人気", photo: null },
          ],
        },
        {
          name: "ケア",
          note: "",
          rows: [
            { name: "トリートメント", price: "¥◯,◯◯◯", from: false, unit: "", duration: "約◯分", desc: "ダメージの状態に合わせて、種類をお選びいただけます。", tag: "", photo: null },
            { name: "ヘッドスパ", price: "¥◯,◯◯◯", from: false, unit: "", duration: "約◯分", desc: "頭皮をほぐして、すっきりと。ゆったり過ごしたい方に。", tag: "", photo: null },
          ],
        },
      ],
      footnote: "例: 表示は税込です。ロングヘアの追加料金・キャンセルの条件は、お店のルールに書き換えてください。",
    }),
    sec("gallery", "scroll", { heading: "スタイルギャラリー", lead: "", images: [] }),
    sec("people", "list", {
      eyebrow: "STAFF",
      heading: "スタッフ",
      lead: "ご担当するスタッフをご紹介します。",
      items: [
        { name: "スタイリスト ◯◯", role: "オーナー・スタイリスト", bio: "ショートからロングまで、扱いやすさを大切にした提案が得意です。お悩みは何でもご相談ください。", facts: ["経験 ◯ 年", "得意: ◯◯", ""], photo: null, links: [...NO_LINKS] },
        { name: "スタイリスト ◯◯", role: "スタイリスト", bio: "くすみカラーやハイライトなど、やわらかな色づかいが好きです。", facts: ["経験 ◯ 年", "", ""], photo: null, links: [...NO_LINKS] },
        { name: "アシスタント ◯◯", role: "アシスタント", bio: "シャンプーとヘッドスパを担当します。気持ちよく過ごしていただけるよう心がけています。", facts: ["", "", ""], photo: null, links: [...NO_LINKS] },
      ],
    }),
    sec("flow", "vertical", {
      eyebrow: "FLOW",
      heading: "ご来店の流れ",
      lead: "はじめての方も、ゆったり過ごしていただけます。",
      steps: [
        { title: "ご予約", body: "ボタンまたはお電話で、ご希望の日時とメニューをお知らせください。", duration: "", image: null },
        { title: "カウンセリング", body: "髪の状態やお悩み、ご希望のイメージをうかがい、施術内容と料金をご案内します。", duration: "約◯分", image: null },
        { title: "施術", body: "ていねいに仕上げます。お飲み物をお出ししますので、ゆったりお過ごしください。", duration: "約◯分", image: null },
        { title: "仕上げ・お会計", body: "ご自宅でのお手入れの方法もお伝えします。次のご来店の目安もご案内します。", duration: "", image: null },
      ],
    }),
    sec("faq", "list", {
      heading: "よくある質問",
      items: [
        { q: "はじめてでも大丈夫ですか？", a: "もちろんです。カウンセリングで髪の状態とご希望をうかがってから、施術内容と料金をご案内します。" },
        { q: "予約なしでも行けますか？", a: "空きがあればご案内できます。確実にお越しいただくには、ご予約をおすすめします。" },
        { q: "日時の変更やキャンセルはできますか？", a: "例: ◯日前までにご連絡いただければ、無料で変更できます。お店のルールに書き換えてください。" },
        { q: "支払い方法を教えてください。", a: "例: 現金・クレジットカード・◯◯Pay に対応しています。お店で使える方法に書き換えてください。" },
      ],
    }),
    sec("info", "columns", {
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
    sec("contact", "split", {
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
