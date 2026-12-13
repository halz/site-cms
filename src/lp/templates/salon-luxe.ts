// サロン「ラグジュアリー」: 余白と静けさで見せる、上質なサロン(完全予約制・少人数のサロン向け)
// 文章の ◯ は、お店の数字・名前・時刻の場所。「例:」で始まる文章は、お店のルールの例(お店の人への指示の文は、見本のデータに入れない。案内は画面の帯・印・公開の確認だけ)

import { type LpTemplate, NO_LINKS, templateSection as sec } from "./types";

export const SALON_LUXE: LpTemplate = {
  id: "salon-luxe",
  industry: "salon",
  label: "ラグジュアリー",
  summary: "余白と静けさで見せる、上質なサロン",
  tags: ["静か", "余白広め", "少なめ"],
  design: { style: "minimal", color: { kind: "preset", id: "mono" }, density: "airy", fixedCta: "bottom" },
  header: { show: "hero", style: "bar", tone: "glass" },
  headerLinks: ["price", "people", "faq", "contact"],
  sampleShop: { name: "サンプルヘアサロン", address: "東京都〇〇区〇〇 1-2-3", phone: "03-0000-0000", openMin: 600, closeMin: 1140, closedWeekdays: [2] },
  sections: [
    sec("hero", "center", {
      eyebrow: "PRIVATE HAIR SALON",
      title: "静かな時間を、髪にも。",
      lead: "ひとりひとりに、ゆっくりと向き合うサロンです。",
      button: { label: "ご予約はこちら", kind: "booking", url: "" },
    }),
    sec("concept", "side", {
      eyebrow: "CONCEPT",
      heading: "余白のある時間",
      body: "急がず、飾らず、髪と向き合う。\nご予約は、◯◯ でお受けします。ゆとりをもって、施術にあたります。\n過ごした時間が、そのまま仕上がりに表れるように。",
    }),
    sec("price", "list", {
      eyebrow: "MENU & PRICE",
      heading: "メニューと料金",
      lead: "料金は目安です。髪の長さや状態によって前後する場合は、事前にお伝えします。",
      categories: [
        {
          name: "カット",
          note: "シャンプー・ブロー込み(例)",
          rows: [
            { name: "カット", price: "¥◯,◯◯◯", from: false, unit: "", duration: "約◯分", desc: "骨格と髪質を見て、ひとつひとつ整えます。", tag: "", photo: null, photoAlt: "" },
            { name: "ドライカット", price: "¥◯,◯◯◯", from: false, unit: "", duration: "約◯分", desc: "乾いた状態で、くせや量を見ながら仕上げます。", tag: "", photo: null, photoAlt: "" },
          ],
        },
        {
          name: "カラー",
          note: "",
          rows: [
            { name: "リタッチ", price: "¥◯,◯◯◯", from: false, unit: "", duration: "約◯分", desc: "根元の伸びた部分を、自然に染めます。", tag: "", photo: null, photoAlt: "" },
            { name: "フルカラー", price: "¥◯,◯◯◯", from: true, unit: "", duration: "約◯分", desc: "深みのある色を、髪の長さに合わせて調合します。", tag: "", photo: null, photoAlt: "" },
          ],
        },
        {
          name: "ケア",
          note: "",
          rows: [
            { name: "トリートメント", price: "¥◯,◯◯◯", from: false, unit: "", duration: "約◯分", desc: "傷みの度合いに合わせて、内容をお選びいただけます。", tag: "", photo: null, photoAlt: "" },
            { name: "ヘッドスパ", price: "¥◯,◯◯◯", from: false, unit: "", duration: "約◯分", desc: "静かな空間で、頭皮をじっくりほぐします。", tag: "", photo: null, photoAlt: "" },
          ],
        },
      ],
      footnote: "例: 表示は税込です。ロングヘアは、長さにより追加料金がかかる場合があります。",
    }),
    sec("people", "feature", {
      eyebrow: "STYLIST",
      heading: "スタイリスト",
      lead: "◯ 名のスタッフで、ていねいにお迎えします。",
      items: [
        { name: "オーナー ◯◯", role: "オーナー・スタイリスト", bio: "落ち着いた雰囲気のなかで、お客様の「いつもの」を大切にしています。お悩みは、ゆっくりお話しください。", facts: ["経験 ◯ 年", "得意: ◯◯", ""], photo: null, photoAlt: "", links: [...NO_LINKS] },
        { name: "スタイリスト ◯◯", role: "スタイリスト", bio: "ミディアムからロングの、やわらかな質感づくりが得意です。", facts: ["経験 ◯ 年", "", ""], photo: null, photoAlt: "", links: [...NO_LINKS] },
        { name: "アシスタント ◯◯", role: "アシスタント", bio: "シャンプーとヘッドスパを担当します。静かにお過ごしいただけるよう努めます。", facts: ["", "", ""], photo: null, photoAlt: "", links: [...NO_LINKS] },
      ],
    }),
    sec("gallery", "scroll", { heading: "スタイルギャラリー", lead: "", images: [] }),
    sec("flow", "vertical", {
      eyebrow: "FLOW",
      heading: "ご来店の流れ",
      lead: "はじめての方も、落ち着いてお過ごしいただけます。",
      steps: [
        { title: "ご予約", body: "ボタンまたはお電話で、ご希望の日時とメニューをお知らせください。", duration: "", image: null, imageAlt: "" },
        { title: "カウンセリング", body: "髪の状態とお好みをうかがい、施術の内容と料金をご案内します。", duration: "約◯分", image: null, imageAlt: "" },
        { title: "施術", body: "お飲み物をご用意します。静かな音楽とともに、ゆったりとお過ごしください。", duration: "約◯分", image: null, imageAlt: "" },
        { title: "お会計・お見送り", body: "ご自宅でのお手入れをお伝えし、次回の目安もご案内します。", duration: "", image: null, imageAlt: "" },
      ],
    }),
    sec("faq", "accordion", {
      heading: "よくある質問",
      items: [
        { q: "はじめてでも大丈夫ですか？", a: "もちろんです。カウンセリングでじっくりお話をうかがってから、施術に入ります。" },
        { q: "お子様連れでも行けますか？", a: "例: 静かな環境を保つため、小学生以上のお客様のご来店をお願いしています。" },
        { q: "日時の変更やキャンセルはできますか？", a: "例: ◯日前までにご連絡いただければ、無料で変更できます。" },
        { q: "支払い方法を教えてください。", a: "例: 現金・クレジットカード・◯◯Pay に対応しています。" },
      ],
    }),
    sec("notes", "box", {
      eyebrow: "NOTICE",
      heading: "ご予約にあたって",
      lead: "心地よくお過ごしいただくために、お願いがあります。",
      items: [
        { title: "例: 完全予約制です", body: "例: ゆとりのある時間をご用意するため、ご予約のお客様のみのご案内です。", important: false },
        { title: "キャンセルについて", body: "例: ご予約の◯日前以降のキャンセルは、料金の◯%をいただく場合があります。", important: true },
        { title: "遅れてのご来店", body: "例: ◯分以上遅れる場合は、お電話でお知らせください。内容を調整することがあります。", important: false },
      ],
    }),
    sec("info", "table", {
      eyebrow: "INFO",
      heading: "ご利用案内",
      lead: "お越しの前に、知っておきたいことをまとめました。",
      rows: [
        { label: "お支払い", value: "例: 現金・クレジットカード・◯◯Pay", kind: "text" },
        { label: "駐車場", value: "例: ◯台あり", kind: "text" },
        { label: "ご予約", value: "例: ◯日前までにご連絡いただくと、お取りしやすくなります", kind: "text" },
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
      image: null, imageAlt: "",
    }),
  ],
};
