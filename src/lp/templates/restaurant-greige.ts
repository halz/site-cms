// 飲食「グレージュ」: グレージュの落ち着いた、文字のメニュー向き(食堂・ビストロ・和食など)
// 文章の ◯ は、お店の数字・名前・時刻・値段に書き換える場所。「例:」で始まる文章は、お店のルールや本物の声に書き換える例

import { type LpTemplate, NO_LINKS, templateSection as sec } from "./types";

export const RESTAURANT_GREIGE: LpTemplate = {
  id: "restaurant-greige",
  industry: "restaurant",
  label: "グレージュ",
  summary: "グレージュの落ち着いた、文字のメニュー向き",
  tags: ["文字メニュー", "落ち着き", "生成り"],
  theme: { palette: "linen", font: "serif", motion: "subtle", layout: "standard" },
  fixedCta: "bottom",
  header: { show: "hero", style: "bar", tone: "base" },
  headerLinks: ["price", "people", "news", "info"],
  design: { style: "natural", color: { kind: "brand", hex: "#8a7560" }, density: "normal", fixedCta: "bottom" },
  sampleShop: { name: "サンプル食堂", address: "東京都〇〇区〇〇 1-2-3", phone: "03-0000-0000", openMin: 690, closeMin: 1320, closedWeekdays: [1] },
  sections: [
    sec("hero", "center", {
      eyebrow: "RESTAURANT",
      title: "ゆっくり、ごちそうさま。",
      lead: "季節の食材を使った料理と、落ち着いた時間をご用意しています。ランチもディナーも、ご予約をおすすめします。",
      button: { label: "席を予約する", kind: "booking", url: "" },
    }),
    sec("concept", "center", {
      heading: "料理への思い",
      body: "旬の食材を、シンプルに。素材のおいしさを引き出すことを、いちばん大切にしています。\n仕入れは毎朝、その日いちばんよいものを選び、できたてをお出しします。\nお酒に合う一皿も、ご用意しています。",
    }),
    sec("reasons", "cards", {
      heading: "お店のこだわり",
      lead: "",
      items: [
        { title: "旬の食材", body: "季節ごとに、その時期いちばんおいしいものを選びます。メニューは仕入れによって変わります。" },
        { title: "手づくり", body: "ソースやだしは、毎日お店で仕込んでいます。素材の味が活きる、やさしい味つけです。" },
        { title: "ゆったりした席", body: "ひとりでも、ご家族でも、ご友人とでも。落ち着いて過ごしていただけます。" },
      ],
    }),
    sec("price", "list", {
      eyebrow: "MENU",
      heading: "お品書き",
      lead: "仕入れにより、内容が変わることがあります。",
      categories: [
        {
          name: "ランチ",
          note: "例: ◯:◯◯〜◯:◯◯ / サラダ・スープ付き",
          rows: [
            { name: "本日のランチ", price: "¥◯,◯◯◯", from: false, unit: "", duration: "", desc: "肉か魚をお選びいただけます。内容は日替わりです。", tag: "人気", photo: null },
            { name: "季節のパスタランチ", price: "¥◯,◯◯◯", from: false, unit: "", duration: "", desc: "旬の野菜を使った、手打ちのパスタです。", tag: "", photo: null },
            { name: "お子様ランチ", price: "¥◯,◯◯◯", from: false, unit: "", duration: "", desc: "小さなお子様向けの、やさしい味つけです。", tag: "", photo: null },
          ],
        },
        {
          name: "ディナー",
          note: "例: ◯◯:◯◯ まで",
          rows: [
            { name: "おまかせコース", price: "¥◯,◯◯◯", from: false, unit: "", duration: "", desc: "前菜・メイン・デザートの全◯品。ご予約の方に。", tag: "", photo: null },
            { name: "本日の鮮魚料理", price: "¥◯,◯◯◯", from: false, unit: "", duration: "", desc: "その日に届いた魚を、いちばんおいしい形で。", tag: "", photo: null },
            { name: "季節の前菜の盛り合わせ", price: "¥◯,◯◯◯", from: false, unit: "", duration: "", desc: "お酒のおともに、少しずついろいろと。", tag: "", photo: null },
          ],
        },
        {
          name: "ドリンク",
          note: "",
          rows: [
            { name: "グラスワイン", price: "¥◯,◯◯◯", from: true, unit: "", duration: "", desc: "赤・白・泡をご用意しています。", tag: "", photo: null },
            { name: "ノンアルコール", price: "¥◯◯◯", from: true, unit: "", duration: "", desc: "季節のジュースやお茶など。", tag: "", photo: null },
          ],
        },
      ],
      footnote: "例: 表示は税込です。アレルギーのある方は、ご予約の際にお知らせください。",
    }),
    sec("gallery", "grid", { heading: "お店と料理の写真", lead: "", images: [] }),
    sec("people", "cards", {
      eyebrow: "STAFF",
      heading: "お店の人",
      lead: "お待ちしています。",
      items: [
        { name: "店主 ◯◯", role: "オーナーシェフ", bio: "◯◯で修業を重ね、◯◯◯◯年に開店しました。素材の味をそのまま味わっていただける料理を目指しています。", facts: ["料理歴 ◯◯ 年", "", ""], photo: null, links: [...NO_LINKS] },
        { name: "ホール ◯◯", role: "ホール・ソムリエ", bio: "お料理に合う飲み物を、ご案内します。お気軽におたずねください。", facts: ["", "", ""], photo: null, links: [...NO_LINKS] },
      ],
    }),
    sec("voices", "cards", {
      heading: "お客様の声",
      note: "※ 例文です。実際のお客様のご感想に、ご本人の了承を得て書き換えてください。",
      items: [
        { text: "例: 素材の味がしっかりしていて、どれも優しい味でした。ゆっくり話せる雰囲気で、また来たいです。", name: "◯◯ さん", attribute: "◯◯代・ご夫婦" },
        { text: "例: 子ども連れでも気兼ねなく過ごせました。お店の方の気づかいがうれしかったです。", name: "◯◯ さん", attribute: "◯◯代・ご家族" },
        { text: "例: 記念日に利用しました。お願いしたお祝いの用意も、すてきに仕上げていただきました。", name: "◯◯ さん", attribute: "◯◯代・会社員" },
      ],
    }),
    sec("faq", "accordion", {
      heading: "よくある質問",
      items: [
        { q: "予約は必要ですか？", a: "ご予約がなくてもご案内できる場合があります。お席を確実にお取りするため、ご予約をおすすめします。" },
        { q: "貸切はできますか？", a: "例: ◯名様から貸切にできます。日程・人数・ご予算を、お問い合わせください。お店のルールに書き換えてください。" },
        { q: "子ども連れでも行けますか？", a: "例: お子様用のいす・食器をご用意しています。お店の対応に書き換えてください。" },
        { q: "アレルギーや苦手な食材に対応できますか？", a: "ご予約のときにお知らせください。できる範囲で対応します。内容によっては、お受けできない場合があります。" },
      ],
    }),
    sec("news", "list", {
      eyebrow: "NEWS",
      heading: "お知らせ",
      lead: "",
      limit: 3,
      staleDays: 180,
      items: [
        { date: "", title: "例: ◯月の営業日のお知らせ", body: "お休みや営業時間の変更を、ここでお知らせします。日付を入れると、古くなったお知らせは自動で隠れます。", tag: "営業", url: "", image: null },
        { date: "", title: "例: 季節のコースが始まります", body: "旬の食材を使った新しいコースをご用意しました。", tag: "新着", url: "", image: null },
        { date: "", title: "例: 年末年始の営業について", body: "お休みの期間と、ご予約の受付についてお知らせします。", tag: "営業", url: "", image: null },
      ],
    }),
    sec("info", "panel", {
      eyebrow: "INFO",
      heading: "お店の情報",
      lead: "お越しの前に、知っておきたいことをまとめました。",
      rows: [
        { label: "席数", value: "◯席(カウンター◯席・テーブル◯席)", kind: "text" },
        { label: "お支払い", value: "例: 現金・クレジットカード・◯◯Pay(お店で使える方法に書き換えてください)", kind: "text" },
        { label: "駐車場", value: "◯台あり(ない場合は「なし」と書きます)", kind: "text" },
        { label: "ご予約", value: "◯名様以上は、◯日前までにご連絡ください", kind: "text" },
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
      image: null,
    }),
  ],
};
