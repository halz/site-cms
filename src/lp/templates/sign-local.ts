// 看板屋「地域の職人」: 施工事例と数字で伝える、親しみのある地域の看板屋(ポップ・お店の色 #17807e)
// 文章の ◯ は、お店の数字・名前・金額・期間・地名・取引先の場所。「例:」で始まる文章は、声やルールの例(お店の人への指示の文は、見本のデータに入れない)

import { type LpTemplate, templateSection as sec } from "./types";

export const SIGN_LOCAL: LpTemplate = {
  id: "sign-local",
  industry: "sign",
  label: "地域の職人",
  summary: "施工事例と数字で伝える、地域の職人",
  tags: ["数字バッジ", "事例重視", "丸み"],
  design: { style: "pop", color: { kind: "brand", hex: "#17807e" }, density: "normal", fixedCta: "auto" },
  header: { show: "always", style: "float", tone: "accent" },
  headerLinks: ["works", "price", "area", "contact"],
  sampleShop: { name: "サンプル看板店", address: "東京都〇〇区〇〇 1-2-3", phone: "03-0000-0000", openMin: 540, closeMin: 1080, closedWeekdays: [0] },
  sections: [
    sec("hero", "center", {
      eyebrow: "SIGN WORKS",
      title: "まちの顔になる看板を、◯◯ の職人が。",
      lead: "お店の看板から会社のサインまで、デザインから取り付けまで、◯◯ が一貫して手がけます。現地の下見と見積もりは、お気軽にご相談ください。",
      button: { label: "見積もりを相談する", kind: "booking", url: "" },
    }),
    sec("stats", "row", {
      eyebrow: "NUMBERS",
      heading: "数字で見る私たち",
      lead: "◯◯ で続けてきた実績を、数字でご紹介します。",
      items: [
        { value: "◯◯", unit: "年", label: "営業年数", caption: "地域で続けてきた年数" },
        { value: "◯,◯◯◯", unit: "件", label: "施工実績", caption: "累計のおおよその件数" },
        { value: "◯◯", unit: "日", label: "最短の納期", caption: "内容によって変わります" },
        { value: "◯◯", unit: "%", label: "ご紹介・再依頼", caption: "繰り返しご依頼いただく割合" },
      ],
    }),
    sec("reasons", "numbered", {
      eyebrow: "REASONS",
      heading: "選ばれる理由",
      lead: "",
      items: [
        { title: "デザインから取り付けまで一貫して", body: "デザイン、製作、取り付けまでを、◯◯ がひとつの窓口で行います。やりとりが少なく、仕上がりのイメージがずれにくいのが強みです。" },
        { title: "下見のうえで、わかりやすく見積もり", body: "現地を見たうえで、サイズ・設置方法・費用をご説明します。納得いただけてから進めますので、ご相談だけでも歓迎です。" },
        { title: "取り付け後の困りごとも相談できます", body: "不具合や汚れなど、取り付け後の困りごともお電話ください。◯◯ 以内を目安に、状況を見てご案内します。" },
      ],
    }),
    sec("works", "grid", {
      eyebrow: "WORKS",
      heading: "施工事例",
      lead: "業種と看板の種類で、事例を絞り込めます。",
      axisLabels: ["業種", "看板の種類"],
      specLabels: ["お客様", "エリア", "内容", "工期"],
      items: [
        { title: "駅前の飲食店の袖看板", tagA: "飲食店", tagB: "袖看板", spec: ["◯◯◯◯", "◯◯市", "電飾の袖看板を新設", "◯日"], image: null, imageAlt: "", imageBefore: null, imageBeforeAlt: "", no: "" },
        { title: "商店街の洋菓子店の壁面サイン", tagA: "小売店", tagB: "壁面サイン", spec: ["◯◯◯◯", "◯◯市", "立体文字の壁面サイン", "◯日"], image: null, imageAlt: "", imageBefore: null, imageBeforeAlt: "", no: "" },
        { title: "医院の入口まわりのサイン", tagA: "医院", tagB: "室内サイン", spec: ["◯◯◯◯", "◯◯区", "案内板とピクトの一式", "◯日"], image: null, imageAlt: "", imageBefore: null, imageBeforeAlt: "", no: "" },
        { title: "不動産店の大きな看板", tagA: "不動産", tagB: "電飾看板", spec: ["◯◯◯◯", "◯◯区", "屋上の大型看板", "◯日"], image: null, imageAlt: "", imageBefore: null, imageBeforeAlt: "", no: "" },
        { title: "カフェの置き型メニュー看板", tagA: "飲食店", tagB: "立て看板", spec: ["◯◯◯◯", "◯◯町", "屋外用の置き看板", "◯日"], image: null, imageAlt: "", imageBefore: null, imageBeforeAlt: "", no: "" },
        { title: "工場の社名サイン", tagA: "工場", tagB: "壁面サイン", spec: ["◯◯◯◯", "◯◯市", "外壁の社名サイン", "◯日"], image: null, imageAlt: "", imageBefore: null, imageBeforeAlt: "", no: "" },
      ],
    }),
    sec("service", "cards", {
      eyebrow: "SERVICE",
      heading: "お受けしている仕事",
      lead: "看板のほか、車や室内のサインまで幅広く承ります。",
      footnote: "",
      items: [
        { name: "看板の製作・取り付け", desc: "袖看板・壁面・立て看板まで、設置場所に合わせて設計します。", tags: ["新設", "交換", "", ""], image: null, imageAlt: "" },
        { name: "電飾・LED看板", desc: "夜も目立つ光る看板を、省エネの LED で製作します。", tags: ["LED", "", "", ""], image: null, imageAlt: "" },
        { name: "車両ラッピング", desc: "営業車や配送車に、お店の名前や連絡先を大きく入れます。", tags: ["車両", "", "", ""], image: null, imageAlt: "" },
        { name: "室内サイン・案内板", desc: "受付や店内の案内を、見やすい文字と色でまとめます。", tags: ["室内", "", "", ""], image: null, imageAlt: "" },
      ],
    }),
    sec("price", "list", {
      eyebrow: "PRICE",
      heading: "料金の目安",
      lead: "大きさ・素材・設置場所で変わります。まずは見積もりをご相談ください。",
      categories: [
        {
          name: "看板",
          note: "例: 製作・取り付けの目安",
          rows: [
            { name: "立て看板", price: "¥◯◯,◯◯◯", from: true, unit: "", duration: "", desc: "例: 屋外用の置き型。デザイン代を含みます。", tag: "", photo: null, photoAlt: "" },
            { name: "壁面サイン", price: "¥◯◯,◯◯◯", from: true, unit: "", duration: "", desc: "切り文字や板面の取り付けまで。", tag: "", photo: null, photoAlt: "" },
            { name: "電飾の袖看板", price: "¥◯◯◯,◯◯◯", from: true, unit: "", duration: "", desc: "例: 電気工事を含む場合は別途見積もりです。", tag: "", photo: null, photoAlt: "" },
          ],
        },
        {
          name: "そのほか",
          note: "",
          rows: [
            { name: "車両ラッピング", price: "¥◯◯,◯◯◯", from: true, unit: "", duration: "", desc: "文字入れのみから全面ラッピングまで。", tag: "", photo: null, photoAlt: "" },
            { name: "現地の下見・見積もり", price: "¥◯,◯◯◯", from: false, unit: "", duration: "", desc: "対応エリアによって、費用が変わる場合があります。", tag: "", photo: null, photoAlt: "" },
          ],
        },
      ],
      taxLabel: "none",
      footnote: "例: 表示の金額は目安です。内容を確認したうえで、正式な見積もりをお出しします。",
    }),
    sec("flow", "vertical", {
      eyebrow: "FLOW",
      heading: "ご依頼の流れ",
      lead: "ご相談から取り付けまで、◯◯ がご一緒します。",
      steps: [
        { title: "ご相談", body: "お電話かフォームで、ご希望をお聞かせください。", duration: "", image: null, imageAlt: "" },
        { title: "現地の下見", body: "設置場所の大きさや周りの環境を確認します。", duration: "◯日", image: null, imageAlt: "" },
        { title: "デザイン・見積もり", body: "デザイン案と費用をご確認いただき、内容を決めます。", duration: "◯日", image: null, imageAlt: "" },
        { title: "製作・取り付け", body: "製作から取り付けまでを、◯◯ の職人が行います。", duration: "◯日", image: null, imageAlt: "" },
      ],
    }),
    sec("clients", "names", {
      eyebrow: "CLIENTS",
      heading: "お取引先",
      lead: "◯◯ のお店や会社から、ご依頼をいただいています。",
      footnote: "",
      items: [
        { name: "◯◯ 食堂", kind: "飲食店", logo: null },
        { name: "◯◯ 医院", kind: "医院", logo: null },
        { name: "◯◯ 不動産", kind: "不動産", logo: null },
        { name: "◯◯ 商店", kind: "小売店", logo: null },
        { name: "◯◯ 工業", kind: "工場", logo: null },
        { name: "◯◯ 市", kind: "自治体", logo: null },
      ],
    }),
    sec("faq", "accordion", {
      eyebrow: "",
      heading: "よくある質問",
      items: [
        { q: "見積もりだけでも頼めますか？", a: "はい、ご相談だけでも大丈夫です。比べてから決めていただいて構いません。" },
        { q: "デザインが決まっていなくても大丈夫ですか？", a: "お店の名前や雰囲気をうかがって、デザインからご提案します。ロゴがあればそのまま使えます。" },
        { q: "取り付けに許可は必要ですか？", a: "場所や大きさによって必要な手続きが変わります。内容に合わせて、必要な案内をお伝えします。" },
        { q: "古い看板の撤去もお願いできますか？", a: "例: はい。撤去と処分も、新しい看板の取り付けと一緒に承ります。" },
      ],
    }),
    sec("area", "tags", {
      eyebrow: "AREA",
      heading: "対応エリア",
      lead: "◯◯県を中心に、お伺いしています。",
      footnote: "",
      groups: [
        { label: "主な対応エリア", note: "", places: "◯◯市、◯◯区、◯◯町、◯◯市" },
        { label: "ご相談ください", note: "", places: "◯◯村、◯◯郡" },
      ],
    }),
    sec("map", "wide", { eyebrow: "", heading: "お店の場所", note: "", showAddress: true, directionsLabel: "Google マップで経路を見る" }),
    sec("voices", "cards", {
      eyebrow: "",
      heading: "お客様の声",
      note: "",
      items: [
        { text: "例: 相談から取り付けまで、ひとりの方が担当してくださり安心でした。お店の雰囲気にぴったりの看板になりました。", name: "◯◯ 様", attribute: "飲食店" },
        { text: "例: 急ぎのお願いにも、日程を調整して対応していただきました。仕上がりもきれいです。", name: "◯◯ 様", attribute: "小売店" },
        { text: "例: 見積もりの内容がわかりやすく、費用の理由まで説明してもらえました。", name: "◯◯ 様", attribute: "医院" },
      ],
    }),
    sec("info", "table", {
      eyebrow: "INFO",
      heading: "会社情報",
      lead: "お問い合わせの前に、知っておきたいことをまとめました。",
      rows: [
        { label: "お支払い", value: "例: 現金・お振込み・請求書払い", kind: "text" },
        { label: "見積もり", value: "例: 下見・見積もりは無料です", kind: "text" },
        { label: "駐車場", value: "例: お客様用に◯台分あります", kind: "text" },
        { label: "対応時間", value: "平日 ◯:◯◯〜◯◯:◯◯", kind: "text" },
      ],
      shopRows: true,
      note: "",
    }),
    sec("news", "list", {
      eyebrow: "NEWS",
      heading: "お知らせ",
      lead: "",
      limit: 3,
      staleDays: 180,
      items: [
        { date: "", title: "例: 年末年始の営業と取り付けのご案内", body: "お休みの期間と、年内の取り付けの受付についてお知らせします。", tag: "営業", url: "", image: null, imageAlt: "" },
        { date: "", title: "例: 新しい施工事例を追加しました", body: "最近の施工事例を、事例のページに追加しました。", tag: "事例", url: "", image: null, imageAlt: "" },
        { date: "", title: "例: LED 看板のご相談が増えています", body: "省エネで長持ちする LED 看板のご相談を、受け付けています。", tag: "新着", url: "", image: null, imageAlt: "" },
      ],
    }),
    sec("contact", "cards", {
      eyebrow: "CONTACT",
      heading: "見積もり・ご相談",
      lead: "ご希望の方法で、お気軽にご連絡ください。",
      methods: [
        { ref: "auto:booking", label: "見積もりを相談する", note: "", primary: true },
        { ref: "auto:tel", label: "", note: "受付 ◯:◯◯〜◯◯:◯◯", primary: false },
      ],
      image: null, imageAlt: "",
    }),
  ],
};
