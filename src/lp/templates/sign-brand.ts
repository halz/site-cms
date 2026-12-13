// 看板屋「ブランド」: 全面の写真と余白で見せる、デザイン重視の看板・サイン会社(ミニマル・navy・ゆったり)
// 文章の ◯ は、お店の数字・名前・金額・期間・地名・取引先の場所。「例:」で始まる文章は、声やルールの例(お店の人への指示の文は、見本のデータに入れない)

import { type LpTemplate, templateSection as sec } from "./types";

export const SIGN_BRAND: LpTemplate = {
  id: "sign-brand",
  industry: "sign",
  label: "ブランド",
  summary: "全面の写真と余白で見せる、デザイン重視",
  tags: ["紺", "余白広め", "事例カード"],
  design: { style: "minimal", color: { kind: "preset", id: "navy" }, density: "airy", fixedCta: "header" },
  header: { show: "hero", style: "bar", tone: "glass" },
  headerLinks: ["works", "service", "clients", "contact"],
  sampleShop: { name: "サンプルデザインスタジオ", address: "東京都〇〇区〇〇 7-8-9", phone: "03-0000-0000", openMin: 600, closeMin: 1080, closedWeekdays: [0, 6] },
  sections: [
    sec("hero", "center", {
      eyebrow: "SIGN DESIGN",
      title: "ブランドの世界観を、かたちにする看板。",
      lead: "お店や会社の考え方を聞き取り、その空気をまとったサインをデザインします。",
      button: { label: "プロジェクトを相談する", kind: "booking", url: "" },
    }),
    sec("stats", "row", {
      eyebrow: "NUMBERS",
      heading: "これまでの歩み",
      lead: "",
      items: [
        { value: "◯◯", unit: "年", label: "デザイン歴", caption: "サインとロゴの制作" },
        { value: "◯◯◯", unit: "件", label: "ブランドサイン", caption: "おおよその制作数" },
        { value: "◯◯", unit: "業種", label: "対応の幅", caption: "◯◯ から ◯◯ まで" },
      ],
    }),
    sec("works", "grid", {
      eyebrow: "WORKS",
      heading: "制作事例",
      lead: "業種と看板の種類で、事例を絞り込めます。",
      axisLabels: ["業種", "看板の種類"],
      specLabels: ["お客様", "エリア", "内容", "工期"],
      items: [
        { title: "ブランドを映す店頭サイン", tagA: "飲食店", tagB: "袖看板", spec: ["◯◯◯◯", "◯◯区", "真鍮文字と間接照明", "◯日"], image: null, imageAlt: "", imageBefore: null, imageBeforeAlt: "", no: "" },
        { title: "静かな色味のクリニックサイン", tagA: "医療", tagB: "壁面サイン", spec: ["◯◯◯◯", "◯◯市", "くすんだ色の切り文字", "◯日"], image: null, imageAlt: "", imageBefore: null, imageBeforeAlt: "", no: "" },
        { title: "ホテルのエントランスサイン", tagA: "宿泊", tagB: "自立看板", spec: ["◯◯◯◯", "◯◯市", "石材と金属の組み合わせ", "◯日"], image: null, imageAlt: "", imageBefore: null, imageBeforeAlt: "", no: "" },
        { title: "オフィスの受付サイン", tagA: "オフィス", tagB: "室内サイン", spec: ["◯◯◯◯", "◯◯区", "受付壁面のロゴ立体化", "◯日"], image: null, imageAlt: "", imageBefore: null, imageBeforeAlt: "", no: "" },
        { title: "ブティックのファサード", tagA: "小売店", tagB: "壁面サイン", spec: ["◯◯◯◯", "◯◯区", "外装全体のサイン計画", "◯日"], image: null, imageAlt: "", imageBefore: null, imageBeforeAlt: "", no: "" },
        { title: "ギャラリーの案内サイン", tagA: "文化施設", tagB: "室内サイン", spec: ["◯◯◯◯", "◯◯市", "控えめな誘導サイン", "◯日"], image: null, imageAlt: "", imageBefore: null, imageBeforeAlt: "", no: "" },
      ],
    }),
    sec("reasons", "split", {
      eyebrow: "APPROACH",
      heading: "デザインの考え方",
      lead: "",
      items: [
        { title: "まず、聞くことから", body: "お店や会社の歴史、大切にしていること、これからの姿をうかがいます。看板はその答えを、街に向けて表すものだと考えています。" },
        { title: "素材と光を選ぶ", body: "真鍮、ステンレス、木、アクリルなど、ブランドに合う素材を選びます。昼と夜の見え方まで、あらかじめ検証します。" },
        { title: "余白をデザインする", body: "文字を足すより、削ることを考えます。見る人の目がとまる余白をつくり、ロゴの印象を引き立てます。" },
      ],
    }),
    sec("service", "photo", {
      eyebrow: "SERVICE",
      heading: "デザインと製作",
      lead: "計画から施工まで、ひとつのチームで進めます。",
      footnote: "",
      items: [
        { name: "サイン計画", desc: "建物全体のサインを、位置や大きさまで含めて設計します。", tags: ["計画", "設計", "", ""], image: null, imageAlt: "" },
        { name: "ロゴ・ブランドデザイン", desc: "看板に展開しやすいロゴや色のルールを、一緒に整えます。", tags: ["ロゴ", "", "", ""], image: null, imageAlt: "" },
        { name: "製作・施工", desc: "◯◯ の工房で、素材の質感まで丁寧に仕上げます。", tags: ["製作", "施工", "", ""], image: null, imageAlt: "" },
      ],
    }),
    sec("price", "list", {
      eyebrow: "PRICE",
      heading: "費用の考え方",
      lead: "内容に合わせて、個別に見積もりします。",
      categories: [
        {
          name: "デザイン・製作",
          note: "例: 目安の金額です",
          rows: [
            { name: "サイン計画の立案", price: "¥◯◯◯,◯◯◯", from: true, unit: "", duration: "", desc: "現地の確認と、デザイン案のご提案まで。", tag: "", photo: null, photoAlt: "" },
            { name: "看板の製作・取り付け", price: "¥◯◯◯,◯◯◯", from: true, unit: "", duration: "", desc: "素材と大きさに応じて変わります。", tag: "", photo: null, photoAlt: "" },
            { name: "ロゴ制作", price: "¥◯◯◯,◯◯◯", from: true, unit: "", duration: "", desc: "例: 展開のルールを含みます。", tag: "", photo: null, photoAlt: "" },
          ],
        },
      ],
      taxLabel: "none",
      footnote: "例: 表示は税別の目安です。まずはご要望をお聞かせください。",
    }),
    sec("flow", "horizontal", {
      eyebrow: "FLOW",
      heading: "進め方",
      lead: "",
      steps: [
        { title: "ヒアリング", body: "お考えやご予算をうかがいます。", duration: "", image: null, imageAlt: "" },
        { title: "デザイン提案", body: "複数の案を、図と素材見本でご説明します。", duration: "◯日", image: null, imageAlt: "" },
        { title: "製作", body: "素材を選び、工房で丁寧に仕上げます。", duration: "◯日", image: null, imageAlt: "" },
        { title: "施工・お引き渡し", body: "現地に設置し、夜の見え方まで確認します。", duration: "◯日", image: null, imageAlt: "" },
      ],
    }),
    sec("clients", "logos", {
      eyebrow: "CLIENTS",
      heading: "お取引先",
      lead: "",
      footnote: "",
      items: [
        { name: "◯◯ ダイニング", kind: "飲食", logo: null },
        { name: "◯◯ クリニック", kind: "医療", logo: null },
        { name: "◯◯ ホテル", kind: "宿泊", logo: null },
        { name: "◯◯ ギャラリー", kind: "文化施設", logo: null },
        { name: "◯◯ ブティック", kind: "小売", logo: null },
        { name: "◯◯ 建築設計", kind: "設計", logo: null },
      ],
    }),
    sec("faq", "accordion", {
      eyebrow: "",
      heading: "よくある質問",
      items: [
        { q: "デザインだけの依頼もできますか？", a: "例: はい。デザインと図面のみのご依頼も承ります。製作や施工は別の会社に依頼されても構いません。" },
        { q: "ブランドのルールがなくても相談できますか？", a: "もちろんです。ロゴや色の整理から、一緒に進めることもできます。" },
        { q: "遠方でも依頼できますか？", a: "対応エリアの外でも、内容によってはお受けできます。まずはご相談ください。" },
      ],
    }),
    sec("area", "tiers", {
      eyebrow: "AREA",
      heading: "対応エリア",
      lead: "",
      footnote: "",
      groups: [
        { label: "通常の対応", note: "", places: "◯◯市、◯◯区、◯◯町" },
        { label: "出張で対応", note: "", places: "◯◯県、◯◯県" },
      ],
    }),
    sec("info", "table", {
      eyebrow: "STUDIO",
      heading: "スタジオ情報",
      lead: "",
      rows: [
        { label: "打ち合わせ", value: "例: 来訪・オンラインのどちらも可能です", kind: "text" },
        { label: "お支払い", value: "例: お振込み・請求書払い", kind: "text" },
        { label: "ご予約", value: "例: ◯日前までにご連絡ください", kind: "text" },
      ],
      shopRows: true,
      note: "",
    }),
    sec("contact", "split", {
      eyebrow: "CONTACT",
      heading: "プロジェクトのご相談",
      lead: "構想の段階でも、お気軽にお声がけください。",
      methods: [
        { ref: "auto:booking", label: "相談を申し込む", note: "", primary: true },
        { ref: "auto:tel", label: "", note: "受付 ◯:◯◯〜◯◯:◯◯", primary: false },
      ],
      image: null, imageAlt: "",
    }),
  ],
};
