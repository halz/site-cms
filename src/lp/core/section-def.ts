// セクションの種類 1 つ分の定義の形。種類ごとの定義は src/lp/sections/<パック>/<種類>/def.ts に 1 つずつ置き、
// src/lp/sections/defs.ts でまとめて登録する。種類を足すときは、定義(def.ts)・表示(view.tsx)・編集フォーム(fields.tsx)・
// AI の答えの形(ai-schema.ts)の 4 つを足して、それぞれの対応表に 1 行足す(足し忘れは型のエラーになる)。
// ここ(def.ts)は純粋な処理だけ。画面の部品や zod は置かない(公開ページに編集用のコードを入れないため)
import type { PhotoSpot } from "./seo-alt";
import type { LpVariant } from "./kit";
import type { LpAdminLink, LpSourceName, LpSources } from "./sources";

/** AI が書き直してよい一覧(項目の数は変えない)。key = props の中の一覧の名前 / name = 画面に出す項目の呼び名 */
export type AiListPart = { key: string; name: string; fields: readonly { key: string; label: string }[] };

/**
 * 画面の上で足す・消す・並べ替えができる一覧(デザイン仕様 3.4)。編集フォームの一覧(fields.tsx)も、同じ値(上限・新しい項目)を使う。
 * path = props の中の場所(入れ子の一覧は、項目の番号を * にする。例: "categories.*.rows")
 * label = 画面に出す項目の呼び名 / max = 項目の上限(LP_LIST_MAX)
 * create = 新しい項目(null = 項目だけを足せない一覧。ギャラリーは写真を選んで足す)
 * photo = 項目の中の写真の場所(ギャラリーのように、項目 = 写真のとき。写真を選んで足す)
 */
export type ListDef = { path: string; label: string; max: number; create: (() => unknown) | null; photo?: string };

/**
 * T = 種類の名前 / P = 内容(props)の型 / N = 使うお店のデータの名前
 */
export type SectionDef<T extends string, P, N extends LpSourceName = never> = {
  type: T;
  /** 名前と説明(セクションを追加する画面に出す) */
  label: string;
  description: string;
  /** デザイン案。先頭が既定。同じ種類のデザイン案は同じ内容(props)を使うので、差し替えても内容は残る */
  variants: readonly [LpVariant, ...LpVariant[]];
  /** 新しく置いたときの内容 */
  defaults: () => P;
  /** 保存値の正規化。o = 保存されていた値 / d = 既定の内容。壊れた値・古い値は既定に戻す */
  normalize: (o: Record<string, unknown>, d: P) => P;
  /** 使うお店のデータ(メニュー・スタッフなど)の名前。店舗情報と予約(ボタンの行き先)はどのセクションにも渡るので書かなくてよい */
  needs: readonly N[];
  /** 画面の上で足す・消す・並べ替えができる一覧(入れ子は外側が先) */
  lists?: readonly ListDef[];
  /**
   * 太字とリンク(**太字** と [文字](行き先))を使える文章の場所。複数行の文章の欄だけ(見出し・ボタンの文字・価格・名前など 1 行の欄は対象外)。
   * 書き方は textLimit などと同じ(一覧の番号は *。例: "items.*.body")。読み方・描き方は core/rich.ts(公開ページと編集画面で同じ parseRich を通す)
   */
  rich?: readonly string[];
  /**
   * 「入れてほしい」文章の場所(P11a)。ここが空のまま公開すると、お客様には空欄に見えるもの(見出し・品名・価格・名前・質問と答え)。
   * 書き方は rich などと同じ(一覧の番号は *。例: "items.*.q")。空かどうかは core/needs.ts が数える。迷うものは入れない(入れたものだけが「未入力」と数えられる)
   */
  recommended?: readonly string[];
  /**
   * 「事実」の文章の場所(P11b)。数字・価格・期間・所要時間・年・住所のように、材料に書かれていなければ作ってはいけない欄。書き方は recommended と同じ(一覧の番号は *)。
   * かんたん開設の AI は、ここに入れる内容が、渡した材料(貼り付け・選んだ投稿・店舗情報・メニュー)にあるときだけ入れる。無いものは空にする(core/setup-ai.ts)。
   * 空にしても、公開ページに空の枠・ラベルが残らない欄だけを入れる(残る欄は recommended にも入れる。保存の検査と公開の表示は変わらない)
   */
  factPaths?: readonly string[];
  /**
   * 事実の欄のうち、値が「お金」の場所(factPaths の中の場所だけ。書き方は factPaths と同じ)。かんたん開設の AI は、ここに書かれた数字を、「¥」や「円」が無くても金額として、材料の金額と照らす(core/setup-ai-facts.ts)。
   * 例: 料金の価格(「¥4」「4」を、材料の「4 種類」の 4 の裏づけにしない)
   */
  moneyPaths?: readonly string[];
  /** ヘッダーのページ内リンクの短い名前(既定)。headerLinkDefault = 新しいページのヘッダーに、はじめからリンクを置く */
  headerLinkLabel: string;
  headerLinkDefault?: true;
  /** ボタン(props.button)を持つ。行き先が未設定で表示されないとき、管理画面で知らせる */
  hasButton?: true;
  /** パララックスの背景にする写真(ページの最初のセクションのとき)。無ければ null */
  backdropImage?: (p: P) => string | null;
  /**
   * 表示される中身の写真(背景・飾りは含めない)の一覧。写真があるものだけ・表示される項目だけ、デザイン案ごとに返す。
   * alt = 公開ページに出す説明(core/seo-alt.ts の resolveAlt)。表示(view)も検索のチェックも、同じこの値を使う
   */
  photos?: (p: P, variant: string) => PhotoSpot[];
  /** 検索結果などに出す説明(ページの説明が未入力のときに使う) */
  metaDescription?: (p: P) => string;
  /** 写真を使うデザイン案か(写真が未設定なら、編集画面で写真を選ぶよう案内する) */
  usesImage?: (variant: string) => boolean;
  /** セクションを追加する画面での分類。integration = 「Instagram・Google の情報」 / industry = 「業種向け」(サービス一覧・注意事項・対応エリア・取引先など) */
  addGroup?: "integration" | "industry";
  /** 使うデータの状態(連携が済んでいて使えるか)。セクションの追加・内容の欄に出す。fix = 使えないときに案内する、直す場所 */
  status?: (d: Pick<LpSources, N>) => { ok: boolean; text: string; fix?: LpAdminLink };
  /**
   * AI 編集: text = 直してもらえる文章の場所 / list = 書き直してよい一覧 / current = AI に見せる「今の内容」(AI が変えてよい項目だけ) /
   * note = 編集画面の AI の欄に出す注意書き(AI が変えないものがあるとき)
   */
  ai: {
    text: readonly { path: string; label: string }[];
    list?: AiListPart;
    /** 入れ子の一覧(料金表のカテゴリの中の行など)で、直してもらえる文章の場所。内容(props)から決める(項目の数は変えない) */
    parts?: (p: P) => { path: string; label: string }[];
    current: (p: P) => Record<string, unknown>;
    note?: string;
  };
};

/** 定義を書くときに使う(型を確かめるだけで、中身は変えない) */
export const defineSection = <T extends string, P, N extends LpSourceName = never>(d: SectionDef<T, P, N>): SectionDef<T, P, N> => d;
