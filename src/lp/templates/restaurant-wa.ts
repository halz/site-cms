// 飲食「和モダン」: 明朝と二重線で整える、和モダンの店(割烹・和食・うどん蕎麦・日本料理など)
// 文章の ◯ は、お店の数字・名前・時刻・値段の場所。「例:」で始まる文章は、お店のルールや声の例(お店の人への指示の文は、見本のデータに入れない。案内は画面の帯・印・公開の確認だけ)

import { type LpTemplate, NO_LINKS, templateSection as sec } from "./types";

export const RESTAURANT_WA: LpTemplate = {
  id: "restaurant-wa",
  industry: "restaurant",
  label: "和モダン",
  summary: "明朝と二重線で整える、和モダンの店",
  tags: ["明朝", "二重線", "縦タブ"],
  design: { style: "classic", color: { kind: "preset", id: "washi" }, density: "airy", fixedCta: "side" },
  header: { show: "hero", style: "bar", tone: "base" },
  headerLinks: ["price", "people", "faq", "info"],
  sampleShop: { name: "サンプル割烹", address: "東京都〇〇区〇〇 2-4-6", phone: "03-0000-0000", openMin: 1020, closeMin: 1380, closedWeekdays: [0] },
  sections: [
    sec("hero", "center", {
      eyebrow: "JAPANESE DINING",
      title: "季節を味わう、静かなひととき。",
      lead: "旬の食材を、だしと火入れでていねいに仕立てます。落ち着いた設えの席で、ゆっくりとお過ごしください。",
      button: { label: "席を予約する", kind: "booking", url: "" },
    }),
    sec("concept", "side", {
      heading: "お店のこと",
      body: "四季の移ろいを、一皿に映すこと。それが、私たちの料理の出発点です。\n仕入れは、その日の朝に決めます。だしは毎日ひき、味つけは控えめに。素材そのものの香りと食感を、いちばんの調味料と考えています。\n器や設えも含めて、お食事の時間をお楽しみいただければ幸いです。",
    }),
    sec("stats", "row", {
      eyebrow: "NUMBERS",
      heading: "数字で見るお店",
      lead: "",
      items: [
        { value: "◯◯", unit: "年", label: "営業年数", caption: "◯◯◯◯年に開店" },
        { value: "◯◯", unit: "席", label: "席数", caption: "例: カウンターと個室" },
        { value: "◯", unit: "品", label: "コースの皿数", caption: "季節ごとに変わります" },
      ],
    }),
    sec("reasons", "numbered", {
      eyebrow: "POLICY",
      heading: "私たちの心がけ",
      lead: "",
      items: [
        { title: "旬を選ぶ", body: "その季節、その土地でいちばんおいしい食材を選びます。献立は、仕入れによって日ごとに変わります。" },
        { title: "だしを大切にする", body: "昆布とかつお節から、毎日ひいています。味の土台となるものだから、手を抜きません。" },
        { title: "しつらえで迎える", body: "季節の花、器、香り。料理の前から、おもてなしは始まっていると考えています。" },
      ],
    }),
    sec("price", "columns", {
      eyebrow: "MENU",
      heading: "お品書き",
      lead: "献立は、仕入れにより変わります。",
      categories: [
        {
          name: "コース",
          note: "例: 要予約・前日まで",
          rows: [
            { name: "◯◯の懐石", price: "¥◯◯,◯◯◯", from: false, unit: "", duration: "", desc: "例: 先付から甘味まで、全◯品。旬の食材をじっくりと。", tag: "おすすめ", photo: null, photoAlt: "" },
            { name: "◯◯の膳", price: "¥◯,◯◯◯", from: false, unit: "", duration: "", desc: "例: 昼のひとときに。小鉢の盛り合わせに、ご飯と汁を添えて。", tag: "", photo: null, photoAlt: "" },
            { name: "おまかせ", price: "¥◯◯,◯◯◯", from: false, unit: "", duration: "", desc: "例: その日の仕入れで、板前が組み立てるコースです。", tag: "", photo: null, photoAlt: "" },
          ],
        },
        {
          name: "一品料理",
          note: "",
          rows: [
            { name: "◯◯の造り", price: "¥◯,◯◯◯", from: false, unit: "", duration: "", desc: "例: その日届いた魚を、おいしい厚みで。", tag: "", photo: null, photoAlt: "" },
            { name: "◯◯の焼き物", price: "¥◯,◯◯◯", from: false, unit: "", duration: "", desc: "例: 旬の魚や野菜を、炭火で香ばしく焼き上げます。", tag: "", photo: null, photoAlt: "" },
            { name: "◯◯の煮物", price: "¥◯,◯◯◯", from: false, unit: "", duration: "", desc: "例: だしをふくませて、ゆっくり炊きます。", tag: "", photo: null, photoAlt: "" },
          ],
        },
        {
          name: "お飲み物",
          note: "例: 飲み物の名前と内容は見本です。",
          rows: [
            { name: "日本酒", price: "¥◯,◯◯◯", from: true, unit: "", duration: "", desc: "例: 料理に合わせて、◯◯種ほどご用意しています。", tag: "", photo: null, photoAlt: "" },
            { name: "お茶・ノンアルコール", price: "¥◯◯◯", from: true, unit: "", duration: "", desc: "例: 季節のお茶や、手づくりのシロップの飲み物など。", tag: "", photo: null, photoAlt: "" },
          ],
        },
      ],
      footnote: "例: 表示は税込です。アレルギーや苦手な食材は、ご予約のときにお知らせください。",
    }),
    sec("people", "feature", {
      eyebrow: "STAFF",
      heading: "お店の人",
      lead: "心を込めて、お迎えします。",
      items: [
        { name: "店主 ◯◯", role: "料理人", bio: "◯◯で修業を重ね、◯◯◯◯年に店を構えました。素材の持ち味を引き出す、控えめな味つけを大切にしています。", facts: ["修業 ◯◯ 年", "", ""], photo: null, photoAlt: "", links: [...NO_LINKS] },
        { name: "女将 ◯◯", role: "接客・器の担当", bio: "お客様の好みをうかがい、器や席をととのえます。お気軽にお声がけください。", facts: ["", "", ""], photo: null, photoAlt: "", links: [...NO_LINKS] },
        { name: "料理長 ◯◯", role: "焼き場・煮方", bio: "火入れと炊き加減を担当しています。", facts: ["", "", ""], photo: null, photoAlt: "", links: [...NO_LINKS] },
      ],
    }),
    sec("timeline", "vertical", {
      eyebrow: "HISTORY",
      heading: "お店のあゆみ",
      lead: "",
      order: "asc",
      items: [
        { year: "◯◯◯◯", title: "開店", body: "小さなカウンターの店として始まりました。", image: null, imageAlt: "" },
        { year: "◯◯◯◯", title: "個室をつくる", body: "ご家族のお祝いや会食のため、落ち着いた個室を設けました。", image: null, imageAlt: "" },
        { year: "◯◯◯◯", title: "現在", body: "変わらぬ味を守りながら、季節の献立を磨いています。", image: null, imageAlt: "" },
      ],
    }),
    sec("gallery", "grid", { heading: "お店と料理の写真", lead: "", images: [] }),
    sec("faq", "list", {
      heading: "よくある質問",
      items: [
        { q: "予約は必要ですか？", a: "例: お席に限りがありますので、ご予約をおすすめします。コースは、前日までのご予約をお願いしています。" },
        { q: "個室は使えますか？", a: "例: ◯名様から個室をご利用いただけます。人数と日程をお知らせください。" },
        { q: "お子様連れでもよいですか？", a: "例: ◯歳以上のお子様から、お席をご用意できます。" },
        { q: "苦手な食材があります。", a: "例: ご予約のときにお知らせください。できる範囲で、献立を調整します。" },
      ],
    }),
    sec("news", "list", {
      eyebrow: "NEWS",
      heading: "お知らせ",
      lead: "",
      limit: 3,
      staleDays: 180,
      items: [
        { date: "", title: "例: ◯月の献立が始まります", body: "旬の食材を使った新しい献立をご用意しました。", tag: "新着", url: "", image: null, imageAlt: "" },
        { date: "", title: "例: ◯月の休業日のお知らせ", body: "お休みの日を、お知らせします。", tag: "営業", url: "", image: null, imageAlt: "" },
        { date: "", title: "例: 年末年始の営業について", body: "お休みの期間と、ご予約の受付についてお知らせします。", tag: "営業", url: "", image: null, imageAlt: "" },
      ],
    }),
    sec("info", "columns", {
      eyebrow: "INFO",
      heading: "お店の情報",
      lead: "お越しの前に、お読みいただけると幸いです。",
      rows: [
        { label: "席数", value: "◯席(カウンター◯席・個室◯室)", kind: "text" },
        { label: "お支払い", value: "例: 現金・クレジットカード・◯◯Pay", kind: "text" },
        { label: "ご予約", value: "◯名様以上は、◯日前までにご連絡ください", kind: "text" },
        { label: "お召し物", value: "例: どうぞお気軽な装いでお越しください", kind: "text" },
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
        { ref: "auto:instagram", label: "", note: "献立の写真をご覧いただけます", primary: false },
      ],
      image: null, imageAlt: "",
    }),
  ],
};
