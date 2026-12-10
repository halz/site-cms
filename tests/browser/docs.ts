// 実ブラウザのテストで使うページの内容。seed.mts が最初に入れ、各テストの前に reset で元に戻す(テスト同士が影響しない)
import { PIXEL_URL as PIXEL } from "./pixel";
import { DEFAULT_LP_THEME, type LpDoc, LP_SECTION_TYPES, LP_SECTIONS, type LpSection, newSection, normalizeLpDoc, starterDoc } from "@/lp/core/doc";

export type PageKind = "input" | "rich" | "direct" | "direct2" | "pubA" | "pubB" | "pubC" | "style" | "styleAll" | "pubD" | "hydL" | "hydS";
/** ページの ID(seed.mts が、この番号で入れる) */
export const PAGE_ID: Record<PageKind, number> = { input: 1, rich: 2, direct: 3, pubA: 4, pubB: 5, direct2: 6, pubC: 7, style: 8, styleAll: 9, pubD: 10, hydL: 11, hydS: 12 };
export const PAGE_SLUG: Record<PageKind, string> = { input: "t-input", rich: "t-rich", direct: "t-direct", pubA: "t-pub-a", pubB: "t-pub-b", direct2: "t-direct2", pubC: "t-pub-c", style: "t-style", styleAll: "t-style-all", pubD: "t-pub-d", hydL: "t-hyd-legacy", hydS: "t-hyd-styled" };
/** direct2 のギャラリーの写真 A・B・C(seed.mts が入れる。色が違うので、どれが入ったか見分けられる) */
export const GALLERY_ASSETS = ["00000000000000000000000000000011", "00000000000000000000000000000012", "00000000000000000000000000000013"] as const;

const sec = (type: Parameters<typeof newSection>[0], id: string, patch: (s: LpSection) => void = () => {}): LpSection => {
  const s = newSection(type, id) as LpSection;
  patch(s);
  return s;
};
const props = (s: LpSection) => s.props as Record<string, unknown>;

export function pageDoc(kind: PageKind): LpDoc {
  let sections: LpSection[];
  if (kind === "input") {
    // 文字の入力: 上限 80 字の見出しと、複数行の本文(太字・リンクなし)
    sections = [
      sec("concept", "a1", (s) => {
        props(s).heading = "入力の確認";
        props(s).body = "最初の文章です。";
      }),
    ];
  } else if (kind === "rich") {
    // 太字・リンク: 本文(太字・リンクを使える欄)と、使えない見出し。FAQ の答え(一覧の中の欄)
    sections = [
      sec("concept", "r1", (s) => {
        props(s).heading = "太字とリンク";
        props(s).body = "お電話か予約ページからご連絡ください。";
      }),
      sec("faq", "r2"),
    ];
  } else if (kind === "style") {
    // スタイル(P5a): 見出し・料金表・よくある質問・予約の案内(スタイルで見た目が変わる代表)
    sections = [
      sec("concept", "s1", (s) => {
        props(s).heading = "スタイルの確認";
        props(s).body = "文章は、スタイルを替えても変わりません。";
      }),
      sec("price", "s2"),
      sec("faq", "s3"),
      sec("cta", "s4"),
    ];
  } else if (kind === "styleAll") {
    // 全部の種類の全部のデザイン案(はみ出しの確認用。テストが、スタイル・密度を書き換えて、プレビューで幅を変えて見る)
    sections = LP_SECTION_TYPES.flatMap((type) =>
      LP_SECTIONS[type].variants.map((v) =>
        sec(type, `a-${type}-${v.id}`, (s) => {
          s.variant = v.id;
        }),
      ),
    );
  } else if (kind === "hydL" || kind === "hydS") {
    // hydration の確認用(hydration.spec.ts): 全部の種類を、既定のデザイン案で 1 つずつ。hydL = スタイルなし(従来方式)、hydS = スタイルあり(新しいページの既定)。公開・プレビュー・編集で 1 ページを使う
    sections = LP_SECTION_TYPES.map((type) => sec(type, `h-${type}`));
  } else if (kind === "pubA" || kind === "pubB" || kind === "pubC" || kind === "pubD") {
    // 公開ページの表示の確認用(テストが本文を書き換えて公開する。公開ページは 60 秒キャッシュされるので、ページを分けて 1 回ずつ使う)
    sections = [
      sec("concept", "p1", (s) => {
        props(s).heading = "公開の確認";
        props(s).body = "はじめの文章です。";
      }),
    ];
  } else if (kind === "direct2") {
    // 直接編集の修正の確認(保存待ち中の項目の移動・フォーカス・複数ドロップ・幅 320): コンセプトの写真(空)・ギャラリー(写真 A・B・C)・流れ・料金表・人物(カード)
    sections = [
      sec("concept", "c", (s) => {
        s.variant = "photo";
      }),
      sec("gallery", "g", (s) => {
        props(s).images = GALLERY_ASSETS.map((id) => ({ src: `/site-assets/${id}`, caption: "" }));
      }),
      sec("flow", "f"),
      sec("price", "pr"),
      // 小さな丸い写真(人物の「カード」)
      sec("people", "pe", (s) => {
        s.variant = "cards";
      }),
    ];
  } else {
    // 直接編集(P4a): 流れ(4 ステップ)・FAQ(2 項目)・ギャラリー(写真 2 枚)・コンセプトの写真・セクションが 6 つ
    sections = [
      sec("concept", "d1", (s) => {
        s.variant = "photo";
      }),
      sec("flow", "d2"),
      sec("faq", "d3"),
      sec("gallery", "d4", (s) => {
        props(s).images = [
          { src: PIXEL, caption: "" },
          { src: PIXEL, caption: "" },
        ];
      }),
      sec("access", "d5"),
      sec("cta", "d6"),
    ];
  }
  const base = starterDoc(() => "x");
  // 見本の指示・案内の帯が出ないよう、sample は付けない
  // hydL だけ、スタイルのない保存済みのページ(従来方式)と同じ設定(既定の見た目・スマホの下の帯なし)にする。新しいページの既定(starterDoc)はスタイルあり
  const doc: LpDoc = kind === "hydL" ? { ...base, theme: { ...DEFAULT_LP_THEME } } : base;
  if (kind === "hydL") delete (doc as Partial<LpDoc>).fixedCta;
  return normalizeLpDoc({ ...doc, sections, header: { ...base.header, links: [] } });
}

