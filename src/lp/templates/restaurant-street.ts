// 飲食「ストリート」: 太い枠と朱色で、元気に見せるにぎやかな店(居酒屋・ラーメン・焼肉・屋台風など)
// 文章の ◯ は、お店の数字・名前・時刻・値段の場所。「例:」で始まる文章は、お店のルールや声の例

import { type LpTemplate, NO_LINKS, templateSection as sec } from "./types";

export const RESTAURANT_STREET: LpTemplate = {
  id: "restaurant-street",
  industry: "restaurant",
  label: "ストリート",
  summary: "太い枠と朱色で、元気に見せるにぎやかな店",
  tags: ["太い枠", "朱色", "元気"],
  design: { style: "pop", color: { kind: "preset", id: "cream" }, density: "normal", fixedCta: "bottom" },
  header: { show: "always", style: "bar", tone: "base" },
  headerLinks: ["price", "voices", "faq", "info"],
  sampleShop: { name: "サンプル酒場", address: "東京都〇〇区〇〇 1-2-3", phone: "03-0000-0000", openMin: 1020, closeMin: 1500, closedWeekdays: [1] },
  sections: [
    sec("hero", "center", {
      eyebrow: "WELCOME!",
      title: "うまい、安い、にぎやか！",
      lead: "仕事帰りも、友だちとの集まりも。大きな声で乾杯できる店です。",
      button: { label: "席を予約する", kind: "booking", url: "" },
    }),
    sec("concept", "center", {
      heading: "こんな店です！",
      body: "ガヤガヤしてて、あったかい。そんな店を目指しています。\n料理はどーんと大盛り、お酒はぐいっと気軽に。\n初めての人も、常連さんも、みんな笑顔で帰ってもらえたらうれしいです！",
    }),
    sec("stats", "band", {
      eyebrow: "NUMBERS",
      heading: "数字で見る、うちの店",
      lead: "",
      items: [
        { value: "◯◯", unit: "品", label: "メニュー数", caption: "例: ぜんぶ手づくり" },
        { value: "◯◯", unit: "席", label: "席数", caption: "例: 団体さんもどうぞ" },
        { value: "◯", unit: "時間", label: "飲み放題", caption: "例: コースでお得に" },
      ],
    }),
    sec("reasons", "numbered", {
      eyebrow: "POINT",
      heading: "選ばれる理由",
      lead: "",
      items: [
        { title: "とにかくボリューム", body: "ひと皿がどーんと大盛り。おなかも気持ちも満たされます！" },
        { title: "お酒の種類が豊富", body: "ビール、ハイボール、サワー、日本酒まで、◯◯ 種類以上そろえています。" },
        { title: "気軽に入れる", body: "ひとりでも、大人数でも、ふらっとどうぞ。" },
      ],
    }),
    sec("price", "columns", {
      eyebrow: "MENU",
      heading: "メニュー",
      lead: "",
      categories: [
        {
          name: "おすすめ料理",
          note: "例: 料理名と内容は見本です。",
          rows: [
            { name: "名物 ◯◯の唐揚げ", price: "¥◯◯◯", from: false, unit: "", duration: "", desc: "外はカリッ、中はジューシー！", tag: "おすすめ", photo: null, photoAlt: "" },
            { name: "◯◯の串盛り", price: "¥◯◯◯", from: false, unit: "", duration: "", desc: "◯◯ でじっくり焼きました。", tag: "", photo: null, photoAlt: "" },
            { name: "山盛りポテト", price: "¥◯◯◯", from: false, unit: "", duration: "", desc: "シェアして食べるのがおすすめ。", tag: "", photo: null, photoAlt: "" },
          ],
        },
        {
          name: "ドリンク",
          note: "例: ドリンクの名前と内容は見本です。",
          rows: [
            { name: "生ビール", price: "¥◯◯◯", from: false, unit: "", duration: "", desc: "キンキンに冷えてます！", tag: "", photo: null, photoAlt: "" },
            { name: "サワー各種", price: "¥◯◯◯", from: true, unit: "", duration: "", desc: "果実たっぷり、◯種類。", tag: "", photo: null, photoAlt: "" },
            { name: "ソフトドリンク", price: "¥◯◯◯", from: true, unit: "", duration: "", desc: "お酒が苦手な人もどうぞ！", tag: "", photo: null, photoAlt: "" },
          ],
        },
        {
          name: "宴会コース",
          note: "例: 要予約・◯名様から",
          rows: [
            { name: "飲み放題付きコース", price: "¥◯,◯◯◯", from: false, unit: "", duration: "", desc: "料理◯品と、◯時間の飲み放題。", tag: "お得", photo: null, photoAlt: "" },
          ],
        },
      ],
      footnote: "例: 表示は税込です。",
    }),
    sec("gallery", "grid", { heading: "お店と料理の写真", lead: "", images: [] }),
    sec("people", "cards", {
      eyebrow: "STAFF",
      heading: "お店のみんな",
      lead: "元気にお迎えします！",
      items: [
        { name: "店長 ◯◯", role: "焼き場担当", bio: "とにかく焼くのが大好き。串の焼き加減はおまかせください！", facts: ["", "", ""], photo: null, photoAlt: "", links: [...NO_LINKS] },
        { name: "ホール ◯◯", role: "接客担当", bio: "笑顔で声をかけます。気軽に話しかけてください！", facts: ["", "", ""], photo: null, photoAlt: "", links: [...NO_LINKS] },
        { name: "料理長 ◯◯", role: "厨房担当", bio: "名物の ◯◯ は、いつも私が担当しています。", facts: ["", "", ""], photo: null, photoAlt: "", links: [...NO_LINKS] },
      ],
    }),
    sec("voices", "bubbles", {
      heading: "お客さんの声",
      note: "例: ご来店のお客様からいただいた、ご感想です。",
      items: [
        { text: "例: 唐揚げがとにかくうまい！毎回これだけは頼みます！", name: "◯◯ さん", attribute: "例: 常連さん" },
        { text: "例: 店員さんが明るくて、気づけばまた来たくなる店です。", name: "◯◯ さん", attribute: "例: 会社帰りの方" },
        { text: "例: 大人数でも気軽に入れて、幹事として助かりました！", name: "◯◯ さん", attribute: "例: 幹事さん" },
      ],
    }),
    sec("news", "cards", {
      eyebrow: "NEWS",
      heading: "お知らせ",
      lead: "",
      limit: 3,
      staleDays: 180,
      items: [
        { date: "", title: "例: 新メニュー登場！", body: "新しい名物料理が仲間入りしました！", tag: "新着", url: "", image: null, imageAlt: "" },
        { date: "", title: "例: ◯月の休業日のお知らせ", body: "お休みの日を、お知らせします。", tag: "営業", url: "", image: null, imageAlt: "" },
        { date: "", title: "例: 宴会コース受付中", body: "歓送迎会のご予約を受け付けています！", tag: "宴会", url: "", image: null, imageAlt: "" },
      ],
    }),
    sec("faq", "accordion", {
      heading: "よくある質問",
      items: [
        { q: "予約なしでも入れますか？", a: "例: 空いていれば大丈夫です！確実に入りたいときは、予約がおすすめです。" },
        { q: "団体でも大丈夫ですか？", a: "例: ◯名様まで、ご案内できます。お気軽にご相談ください！" },
        { q: "飲み放題はありますか？", a: "例: コースのご予約で、飲み放題をつけられます。" },
        { q: "禁煙席はありますか？", a: "例: 全席禁煙です。喫煙は、お店の外の喫煙所をご利用ください。" },
      ],
    }),
    sec("info", "panel", {
      eyebrow: "INFO",
      heading: "お店の情報",
      lead: "",
      rows: [
        { label: "席数", value: "◯席(カウンター◯席・テーブル◯席)", kind: "text" },
        { label: "お支払い", value: "例: 現金・クレジットカード・◯◯Pay", kind: "text" },
        { label: "貸切", value: "◯名様から、ご相談ください", kind: "text" },
      ],
      shopRows: true,
      note: "",
    }),
    sec("contact", "cards", {
      eyebrow: "CONTACT",
      heading: "予約はこちら！",
      lead: "お待ちしてます！",
      methods: [
        { ref: "auto:booking", label: "", note: "", primary: true },
        { ref: "auto:tel", label: "", note: "受付 ◯◯:◯◯〜◯◯:◯◯", primary: false },
      ],
      image: null, imageAlt: "",
    }),
  ],
};
