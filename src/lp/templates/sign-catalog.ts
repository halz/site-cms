// 看板屋「堅実カタログ」: 表と実績を整然と並べる、堅実な法人向けの看板・サイン会社(力強い・steel・詰め)
// 文章の ◯ は、お店の数字・名前・金額・期間・地名・取引先の場所。「例:」で始まる文章は、声やルールの例(お店の人への指示の文は、見本のデータに入れない)

import { type LpTemplate, templateSection as sec } from "./types";

export const SIGN_CATALOG: LpTemplate = {
  id: "sign-catalog",
  industry: "sign",
  label: "堅実カタログ",
  summary: "表と実績を整然と並べる、堅実なカタログ",
  tags: ["表が多い", "赤", "高密度"],
  design: { style: "bold", color: { kind: "preset", id: "steel" }, density: "tight", fixedCta: "header" },
  header: { show: "always", style: "bar", tone: "base" },
  headerLinks: ["works", "service", "price", "contact"],
  sampleShop: { name: "サンプルサイン工業", address: "東京都〇〇区〇〇 4-5-6", phone: "03-0000-0000", openMin: 510, closeMin: 1050, closedWeekdays: [0, 6] },
  sections: [
    sec("hero", "center", {
      eyebrow: "SIGNAGE CATALOG",
      title: "企画から施工まで、サインを一社で。",
      lead: "屋外看板、館内サイン、車両表示まで、法人のお客様のサイン計画を一括でお引き受けします。仕様と実績を整理してご案内しますので、比較検討にもご利用ください。",
      button: { label: "見積もり・資料請求", kind: "booking", url: "" },
    }),
    sec("stats", "band", {
      eyebrow: "RECORD",
      heading: "実績の概要",
      lead: "",
      items: [
        { value: "◯◯", unit: "年", label: "創業からの年数", caption: "法人のお客様を中心に" },
        { value: "◯,◯◯◯", unit: "件", label: "累計の施工件数", caption: "おおよその累計" },
        { value: "◯◯", unit: "社", label: "継続のお取引先", caption: "年間の取引がある会社" },
        { value: "◯◯", unit: "名", label: "施工スタッフ", caption: "職人の人数" },
      ],
    }),
    sec("reasons", "cards", {
      eyebrow: "STRENGTH",
      heading: "私たちの強み",
      lead: "",
      items: [
        { title: "仕様を書面で明確に", body: "サイズ・素材・設置方法・費用を、見積書と仕様書にまとめてお渡しします。社内の稟議や比較にそのままお使いいただけます。" },
        { title: "製作の体制", body: "切り文字、シート、電飾、塗装まで ◯◯ で製作します。品質と納期を管理しやすく、急な修正にも対応できます。" },
        { title: "複数拠点の一括対応", body: "店舗や事務所が複数あるお客様には、デザインの統一と設置スケジュールを一括でお引き受けします。" },
        { title: "保守・点検まで", body: "設置後の点検や、電飾の球切れ・汚れの対応も承ります。長くお使いいただくための体制を整えています。" },
      ],
    }),
    sec("works", "table", {
      eyebrow: "WORKS",
      heading: "施工実績一覧",
      lead: "業種と看板の種類で絞り込めます。",
      axisLabels: ["業種", "看板の種類"],
      specLabels: ["お客様", "エリア", "内容", "工期"],
      items: [
        { title: "本社ビルの屋上サイン", tagA: "オフィス", tagB: "屋上看板", spec: ["◯◯◯◯", "◯◯区", "社名の立体文字を設置", "◯日"], image: null, imageAlt: "", imageBefore: null, imageBeforeAlt: "", no: "" },
        { title: "工場外壁の社名表示", tagA: "工場", tagB: "壁面サイン", spec: ["◯◯◯◯", "◯◯市", "外壁へのシート施工", "◯日"], image: null, imageAlt: "", imageBefore: null, imageBeforeAlt: "", no: "" },
        { title: "病院の館内案内サイン", tagA: "医療", tagB: "室内サイン", spec: ["◯◯◯◯", "◯◯市", "案内板と誘導サイン一式", "◯日"], image: null, imageAlt: "", imageBefore: null, imageBeforeAlt: "", no: "" },
        { title: "商業施設の袖看板", tagA: "商業施設", tagB: "電飾看板", spec: ["◯◯◯◯", "◯◯区", "テナント用の電飾看板", "◯日"], image: null, imageAlt: "", imageBefore: null, imageBeforeAlt: "", no: "" },
        { title: "ロードサイドの自立看板", tagA: "小売店", tagB: "自立看板", spec: ["◯◯◯◯", "◯◯町", "高さのある自立看板", "◯日"], image: null, imageAlt: "", imageBefore: null, imageBeforeAlt: "", no: "" },
        { title: "営業車両の社名入れ", tagA: "運輸", tagB: "車両表示", spec: ["◯◯◯◯", "◯◯市", "車両へのカッティング", "◯日"], image: null, imageAlt: "", imageBefore: null, imageBeforeAlt: "", no: "" },
        { title: "学校の校名サイン", tagA: "教育", tagB: "壁面サイン", spec: ["◯◯◯◯", "◯◯市", "正門の校名プレート", "◯日"], image: null, imageAlt: "", imageBefore: null, imageBeforeAlt: "", no: "" },
        { title: "店舗の統一サイン", tagA: "小売店", tagB: "電飾看板", spec: ["◯◯◯◯", "◯◯県", "複数店舗の一括施工", "◯日"], image: null, imageAlt: "", imageBefore: null, imageBeforeAlt: "", no: "" },
      ],
    }),
    sec("service", "list", {
      eyebrow: "SERVICE",
      heading: "製作・施工の内容",
      lead: "サイン全般を、仕様に合わせて製作します。",
      footnote: "",
      items: [
        { name: "屋外看板", desc: "屋上・壁面・自立・袖看板などを、設置場所と構造に合わせて設計・製作します。", tags: ["設計", "製作", "施工", ""], image: null, imageAlt: "" },
        { name: "電飾・LED サイン", desc: "内照式や LED の電飾サイン。電気工事も含めて、一括でお引き受けします。", tags: ["LED", "電気工事", "", ""], image: null, imageAlt: "" },
        { name: "館内サイン・案内表示", desc: "受付、誘導、フロア案内などを、読みやすさとデザインの統一を考えて製作します。", tags: ["室内", "案内", "", ""], image: null, imageAlt: "" },
        { name: "車両表示・ラッピング", desc: "社用車の社名入れから、全面のラッピングまで。◯◯ の、耐久性のあるフィルムを使います。", tags: ["車両", "", "", ""], image: null, imageAlt: "" },
        { name: "保守・点検", desc: "定期点検、清掃、部品の交換を承ります。◯◯ の点検で、安全に長くお使いいただけます。", tags: ["点検", "保守", "", ""], image: null, imageAlt: "" },
      ],
    }),
    sec("price", "columns", {
      eyebrow: "PRICE",
      heading: "価格の目安",
      lead: "仕様により変動します。正式な金額は、見積書でご案内します。",
      categories: [
        {
          name: "屋外看板",
          note: "製作・取り付け",
          rows: [
            { name: "壁面サイン(切り文字)", price: "¥◯◯◯,◯◯◯", from: true, unit: "", duration: "", desc: "文字の大きさ・素材で変わります。", tag: "", photo: null, photoAlt: "" },
            { name: "自立看板", price: "¥◯◯◯,◯◯◯", from: true, unit: "", duration: "", desc: "例: 基礎工事を含む場合は別途です。", tag: "", photo: null, photoAlt: "" },
            { name: "電飾の袖看板", price: "¥◯◯◯,◯◯◯", from: true, unit: "", duration: "", desc: "例: 電気工事を含みます。", tag: "", photo: null, photoAlt: "" },
          ],
        },
        {
          name: "室内・車両",
          note: "製作・施工",
          rows: [
            { name: "館内サイン(一式)", price: "¥◯◯◯,◯◯◯", from: true, unit: "", duration: "", desc: "数量・仕様で変わります。", tag: "", photo: null, photoAlt: "" },
            { name: "車両の社名入れ", price: "¥◯◯,◯◯◯", from: true, unit: "", duration: "", desc: "車両ごとの目安です。", tag: "", photo: null, photoAlt: "" },
            { name: "現地調査・見積もり", price: "¥◯,◯◯◯", from: false, unit: "", duration: "", desc: "対応エリアによって、費用が変わる場合があります。", tag: "", photo: null, photoAlt: "" },
          ],
        },
      ],
      taxLabel: "none",
      footnote: "例: 表示は税別の目安です。足場や許可申請が必要な場合は、別途見積もりします。",
    }),
    sec("flow", "horizontal", {
      eyebrow: "FLOW",
      heading: "ご依頼から納品まで",
      lead: "",
      steps: [
        { title: "お問い合わせ", body: "お電話またはフォームから、ご要望をお知らせください。", duration: "", image: null, imageAlt: "" },
        { title: "現地調査", body: "設置場所の寸法と周辺の状況を確認します。", duration: "◯日", image: null, imageAlt: "" },
        { title: "見積もり・仕様確認", body: "図面と見積書をご提示し、仕様を確定します。", duration: "◯日", image: null, imageAlt: "" },
        { title: "製作・施工", body: "◯◯ で製作し、現地で施工します。", duration: "◯日", image: null, imageAlt: "" },
        { title: "検査・お引き渡し", body: "仕上がりを一緒に確認し、お引き渡しします。", duration: "", image: null, imageAlt: "" },
      ],
    }),
    sec("clients", "kinds", {
      eyebrow: "CLIENTS",
      heading: "お取引先の業種",
      lead: "◯◯ など、さまざまな業種のお客様にご利用いただいています。",
      footnote: "",
      items: [
        { name: "◯◯ 工業", kind: "製造業", logo: null },
        { name: "◯◯ 建設", kind: "建設・不動産", logo: null },
        { name: "◯◯ 病院", kind: "医療・福祉", logo: null },
        { name: "◯◯ 運輸", kind: "運輸・物流", logo: null },
        { name: "◯◯ 学園", kind: "教育", logo: null },
        { name: "◯◯ 商事", kind: "小売・流通", logo: null },
      ],
    }),
    sec("faq", "list", {
      eyebrow: "",
      heading: "よくある質問",
      items: [
        { q: "仕様書や図面は出してもらえますか？", a: "はい。見積もりと一緒に、寸法や素材を記した図面をお渡しします。" },
        { q: "複数拠点の一括発注はできますか？", a: "できます。デザインの統一、納期の調整、設置のスケジュールを一括でお引き受けします。" },
        { q: "夜間や休日の施工は可能ですか？", a: "営業中の施設など、時間に制約がある場合は、夜間や休日の施工も相談できます。" },
        { q: "設置後の点検は頼めますか？", a: "定期点検の契約も承ります。内容と費用は、状況に合わせてご案内します。" },
      ],
    }),
    sec("area", "list", {
      eyebrow: "AREA",
      heading: "対応エリア",
      lead: "◯◯県を中心に、周辺の地域までお伺いします。",
      footnote: "",
      groups: [
        { label: "主な対応エリア", note: "", places: "◯◯市、◯◯区、◯◯町、◯◯市" },
        { label: "出張の対応", note: "", places: "◯◯県、◯◯県" },
        { label: "ご相談ください", note: "", places: "上記以外の地域" },
      ],
    }),
    sec("map", "split", { eyebrow: "", heading: "本社・工場の場所", note: "", showAddress: true, directionsLabel: "Google マップで経路を見る" }),
    sec("info", "columns", {
      eyebrow: "COMPANY",
      heading: "会社概要",
      lead: "",
      rows: [
        { label: "対応時間", value: "平日 ◯:◯◯〜◯◯:◯◯", kind: "text" },
        { label: "お支払い", value: "例: 請求書払い・お振込み", kind: "text" },
        { label: "見積もり", value: "例: 仕様確認のうえ、書面でご案内します", kind: "text" },
        { label: "駐車場", value: "例: 来訪のお客様用に◯台分あります", kind: "text" },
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
        { date: "", title: "例: 年末年始の営業と納期のご案内", body: "お休みの期間と、年内の施工の受付についてお知らせします。", tag: "営業", url: "", image: null, imageAlt: "" },
        { date: "", title: "例: 施工実績を更新しました", body: "最近の施工実績を、一覧に追加しました。", tag: "実績", url: "", image: null, imageAlt: "" },
        { date: "", title: "例: 新しい LED サインの取り扱いを始めました", body: "省電力の LED サインを、仕様書とあわせてご案内できます。", tag: "新着", url: "", image: null, imageAlt: "" },
      ],
    }),
    sec("contact", "cards", {
      eyebrow: "CONTACT",
      heading: "見積もり・資料請求",
      lead: "仕様やご予算が決まっていなくても、お気軽にご相談ください。",
      methods: [
        { ref: "auto:booking", label: "見積もりを依頼する", note: "", primary: true },
        { ref: "auto:tel", label: "", note: "受付 ◯:◯◯〜◯◯:◯◯", primary: false },
      ],
      image: null, imageAlt: "",
    }),
  ],
};
