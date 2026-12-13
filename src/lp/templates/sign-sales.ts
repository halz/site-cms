// 看板屋「営業型」: 事例を先に見せ、すぐ見積もりへ導く、スピード重視の看板屋(力強い・お店の色 #d9560b・詰め)
// 文章の ◯ は、お店の数字・名前・金額・期間・地名・取引先の場所。「例:」で始まる文章は、声やルールの例(お店の人への指示の文は、見本のデータに入れない)

import { type LpTemplate, templateSection as sec } from "./types";

export const SIGN_SALES: LpTemplate = {
  id: "sign-sales",
  industry: "sign",
  label: "営業型",
  summary: "事例を先に見せ、すぐ見積もりへ導く",
  tags: ["橙", "事例が先", "高密度"],
  design: { style: "bold", color: { kind: "brand", hex: "#d9560b" }, density: "tight", fixedCta: "auto" },
  header: { show: "always", style: "bar", tone: "accent" },
  headerLinks: ["works", "price", "flow", "contact"],
  sampleShop: { name: "サンプル看板サービス", address: "東京都〇〇区〇〇 2-3-4", phone: "03-0000-0000", openMin: 540, closeMin: 1080, closedWeekdays: [0] },
  sections: [
    sec("hero", "center", {
      eyebrow: "FAST ESTIMATE",
      title: "看板の見積もり、◯◯ 以内にお届けします。",
      lead: "写真と寸法をお送りいただければ、概算をすばやくご案内します。まずは事例をご覧のうえ、イメージに近いものをお知らせください。",
      button: { label: "いますぐ見積もりを依頼", kind: "booking", url: "" },
    }),
    sec("stats", "band", {
      eyebrow: "SPEED",
      heading: "スピードと実績",
      lead: "",
      items: [
        { value: "◯◯", unit: "分", label: "ご返信の目安", caption: "お問い合わせから" },
        { value: "◯", unit: "日", label: "最短の概算", caption: "内容によります" },
        { value: "◯◯", unit: "日", label: "最短の納期", caption: "看板の種類で変わります" },
        { value: "◯,◯◯◯", unit: "件", label: "施工実績", caption: "累計のおおよその件数" },
      ],
    }),
    sec("works", "compare", {
      eyebrow: "WORKS",
      heading: "施工事例",
      lead: "業種と看板の種類で、事例を絞り込めます。",
      axisLabels: ["業種", "看板の種類"],
      specLabels: ["お客様", "エリア", "内容", "工期"],
      items: [
        { title: "古い袖看板の交換", tagA: "飲食店", tagB: "袖看板", spec: ["◯◯◯◯", "◯◯市", "電飾看板への交換", "◯日"], image: null, imageAlt: "", imageBefore: null, imageBeforeAlt: "", no: "" },
        { title: "シャッターへの文字入れ", tagA: "小売店", tagB: "シート施工", spec: ["◯◯◯◯", "◯◯区", "営業時間と店名を追加", "◯日"], image: null, imageAlt: "", imageBefore: null, imageBeforeAlt: "", no: "" },
        { title: "外壁の色あせサインの更新", tagA: "工場", tagB: "壁面サイン", spec: ["◯◯◯◯", "◯◯市", "社名の貼り替え", "◯日"], image: null, imageAlt: "", imageBefore: null, imageBeforeAlt: "", no: "" },
        { title: "新店舗の立て看板", tagA: "美容", tagB: "立て看板", spec: ["◯◯◯◯", "◯◯町", "両面の置き看板", "◯日"], image: null, imageAlt: "", imageBefore: null, imageBeforeAlt: "", no: "" },
        { title: "営業車の社名入れ", tagA: "建設", tagB: "車両表示", spec: ["◯◯◯◯", "◯◯市", "車両へのカッティング", "◯日"], image: null, imageAlt: "", imageBefore: null, imageBeforeAlt: "", no: "" },
        { title: "医院の突き出し看板", tagA: "医院", tagB: "袖看板", spec: ["◯◯◯◯", "◯◯区", "夜も見える LED 看板", "◯日"], image: null, imageAlt: "", imageBefore: null, imageBeforeAlt: "", no: "" },
      ],
    }),
    sec("reasons", "numbered", {
      eyebrow: "REASONS",
      heading: "選ばれる理由",
      lead: "",
      items: [
        { title: "見積もりの早さ", body: "写真と寸法があれば、概算を ◯◯ 以内にお出しします。比較のための見積もりも歓迎です。" },
        { title: "納期の目安をお伝え", body: "製作から取り付けまでの日程を、◯◯ までにお伝えします。急ぎの案件も、まずはご相談ください。" },
        { title: "追加費用の説明が明確", body: "足場や電気工事など、別にかかる費用は、見積書の段階で分けて記載します。" },
      ],
    }),
    sec("service", "cards", {
      eyebrow: "SERVICE",
      heading: "対応メニュー",
      lead: "",
      footnote: "",
      items: [
        { name: "看板の新設・交換", desc: "袖看板、壁面、立て看板、自立看板まで対応します。", tags: ["新設", "交換", "", ""], image: null, imageAlt: "" },
        { name: "シート・文字入れ", desc: "窓、シャッター、車両に、◯日ほどで施工します。", tags: ["短納期", "", "", ""], image: null, imageAlt: "" },
        { name: "LED への交換", desc: "古い蛍光灯の看板を、省エネの LED に切り替えます。", tags: ["LED", "", "", ""], image: null, imageAlt: "" },
        { name: "撤去・修理", desc: "古い看板の撤去、破損や汚れの修理にも対応します。", tags: ["撤去", "修理", "", ""], image: null, imageAlt: "" },
      ],
    }),
    sec("price", "list", {
      eyebrow: "PRICE",
      heading: "料金の目安",
      lead: "条件によって変わります。まずは概算をご相談ください。",
      categories: [
        {
          name: "よくあるご依頼",
          note: "例: 目安の金額",
          rows: [
            { name: "立て看板", price: "¥◯◯,◯◯◯", from: true, unit: "", duration: "", desc: "デザイン代込みの目安です。", tag: "人気", photo: null, photoAlt: "" },
            { name: "窓・シャッターへの文字入れ", price: "¥◯◯,◯◯◯", from: true, unit: "", duration: "", desc: "面積と色数で変わります。", tag: "", photo: null, photoAlt: "" },
            { name: "壁面サイン", price: "¥◯◯◯,◯◯◯", from: true, unit: "", duration: "", desc: "取り付けまで含む目安です。", tag: "", photo: null, photoAlt: "" },
            { name: "電飾の袖看板", price: "¥◯◯◯,◯◯◯", from: true, unit: "", duration: "", desc: "電気工事を含む場合があります。", tag: "", photo: null, photoAlt: "" },
          ],
        },
      ],
      taxLabel: "none",
      footnote: "例: 表示は税別の目安です。足場の費用は、場所によって別途かかります。",
    }),
    sec("flow", "vertical", {
      eyebrow: "FLOW",
      heading: "ご依頼の流れ",
      lead: "",
      steps: [
        { title: "写真と寸法を送る", body: "設置場所の写真と、おおよその寸法をお送りください。", duration: "約◯分", image: null, imageAlt: "" },
        { title: "概算のご案内", body: "概算の金額と、日程の目安をご連絡します。", duration: "◯日", image: null, imageAlt: "" },
        { title: "現地調査・正式な見積もり", body: "現地を確認し、正式な見積もりと図面をお出しします。", duration: "◯日", image: null, imageAlt: "" },
        { title: "製作・取り付け", body: "ご注文後、◯日ほどで製作して取り付けます。", duration: "◯日", image: null, imageAlt: "" },
      ],
    }),
    sec("clients", "logos", {
      eyebrow: "CLIENTS",
      heading: "お取引先",
      lead: "",
      footnote: "",
      items: [
        { name: "◯◯ 食堂", kind: "飲食", logo: null },
        { name: "◯◯ 工務店", kind: "建設", logo: null },
        { name: "◯◯ 医院", kind: "医療", logo: null },
        { name: "◯◯ 商店", kind: "小売", logo: null },
        { name: "◯◯ サロン", kind: "美容", logo: null },
        { name: "◯◯ 運輸", kind: "運輸", logo: null },
      ],
    }),
    sec("voices", "cards", {
      eyebrow: "",
      heading: "お客様の声",
      note: "",
      items: [
        { text: "例: 見積もりの返事が早くて助かりました。日程も最初に教えてもらえたので、開店に間に合いました。", name: "◯◯ 様", attribute: "飲食店" },
        { text: "例: 追加でかかる費用を先に説明してもらえて、安心して頼めました。", name: "◯◯ 様", attribute: "建設" },
        { text: "例: 古い看板が見違えるほど明るくなりました。夜でもよく目立ちます。", name: "◯◯ 様", attribute: "医院" },
      ],
    }),
    sec("faq", "accordion", {
      eyebrow: "",
      heading: "よくある質問",
      items: [
        { q: "写真だけで見積もりはもらえますか？", a: "はい。写真と寸法から、概算をご案内します。正式な金額は、現地を確認してからお出しします。" },
        { q: "急ぎの依頼でも間に合いますか？", a: "内容によります。納期の希望をお知らせください。可能な日程をお返事します。" },
        { q: "他社の見積もりと比べたいのですが。", a: "比較のための見積もりも歓迎です。仕様をそろえて、わかりやすくご案内します。" },
        { q: "支払いは分けられますか？", a: "ご相談ください。内容に合わせて、お支払いの方法をご案内します。" },
      ],
    }),
    sec("area", "tiers", {
      eyebrow: "AREA",
      heading: "対応エリア",
      lead: "例: エリアによって、現地調査の費用が変わります。",
      footnote: "",
      groups: [
        { label: "◯ 時間で伺うエリア", note: "", places: "◯◯市、◯◯区、◯◯町" },
        { label: "日程を調整するエリア", note: "", places: "◯◯市、◯◯郡" },
        { label: "ご相談ください", note: "", places: "上記以外の地域" },
      ],
    }),
    sec("map", "wide", { eyebrow: "", heading: "お店の場所", note: "", showAddress: true, directionsLabel: "Google マップで経路を見る" }),
    sec("info", "table", {
      eyebrow: "INFO",
      heading: "店舗情報",
      lead: "",
      rows: [
        { label: "お支払い", value: "例: 現金・お振込み・請求書払い", kind: "text" },
        { label: "見積もり", value: "例: 概算は無料です", kind: "text" },
        { label: "ご返信", value: "例: 平日の営業時間内に、順にご連絡します", kind: "text" },
      ],
      shopRows: true,
      note: "",
    }),
    sec("contact", "buttons", {
      eyebrow: "CONTACT",
      heading: "いますぐ見積もり",
      lead: "写真と寸法があれば、◯◯ 以内にご案内できます。",
      methods: [
        { ref: "auto:booking", label: "見積もりを依頼する", note: "", primary: true },
        { ref: "auto:tel", label: "", note: "受付 ◯:◯◯〜◯◯:◯◯", primary: false },
      ],
      image: null, imageAlt: "",
    }),
  ],
};
