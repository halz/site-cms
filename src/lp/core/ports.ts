// LP(将来の CMS)が、載っているアプリ(いまはこのサイト管理アプリ)に頼むことの一覧。型だけを置く。
// LP のコードは、アプリの機能をこの形を通してだけ使う。実装は src/lp/host(このアプリに組み込むときのもの)。
// 別のアプリに載せる・単体のサービスにするときは、host の実装を差し替える。
//
// 決まり(HTTP 越しの実装にも差し替えられるように):
// - 関数はすべて非同期
// - 受け渡すのは JSON にできる値(DB の行・画面の部品・アプリ側の権限の型は渡さない)。写真のバイト列(data.image)だけは例外
// - お店のデータ(data.load)は、LP に出す項目だけを 1 つずつ写したもの。お客様の個人情報は入れない
import type { ZodType } from "zod";
import type { LpAdminLink, LpData, LpSourceName } from "./sources";

/** ログイン中の人が LP でできること */
export type LpAccess = {
  enabled: boolean; // LP 機能がオン
  edit: boolean; // 作成・編集(下書きまで)
  publish: boolean; // 公開・非公開・削除
  view: boolean; // LP の画面を開ける(編集か公開のどちらかができる)
};

/** 操作の記録(監査ログ)に残す操作 */
export type LpAuditAction =
  | "lp.create"
  | "lp.update"
  | "lp.edit"
  | "lp.image"
  | "lp.ai_edit"
  | "lp.ai_draft"
  | "lp.ai_setup"
  | "lp.checkpoint"
  | "lp.restore"
  | "lp.publish"
  | "lp.unpublish"
  | "lp.home"
  | "lp.delete"
  | "lp.settings";

/** AI 編集の状態。ready = 設定が済んでいて使える / remaining = 今月あと何回使えるか(null = 上限なし) */
export type LpAiStatus = { ready: boolean; remaining: number | null; provider: string; providerLabel: string; model: string };

export interface LpHost {
  auth: {
    access(): Promise<LpAccess>;
    /** 履歴・操作の記録に残す「だれが」(owner / staff) */
    actor(): Promise<string>;
    /** サイトの提供側(Godmode)の人か。「検索での見つかりやすさ」の、提供側の項目(お店専用のドメイン)を出すかどうかに使う */
    isProvider(): Promise<boolean>;
    /**
     * サーバーだけが作れる印(署名つき)を作る。purpose = 用途の名前(用途が違えば、同じ内容でも別の印になる)。
     * かんたん開設の AI の「答えの証明」に使う。鍵が使えないときは投げる
     */
    sign(purpose: string, data: string): Promise<string>;
  };
  audit: {
    /** pageId = どの LP の操作か(LP 全体の設定なら null) */
    record(action: LpAuditAction, entry: { pageId: number | null; details?: Record<string, unknown> }): Promise<void>;
    /** 同じ人が同じ操作を最近(since 以降)記録したか。自動保存のたびに記録が増えないようにまとめるのに使う */
    recent(action: LpAuditAction, pageId: number, actor: string, sinceIso: string): Promise<boolean>;
  };
  ai: {
    status(): Promise<LpAiStatus>;
    /** AI への前提(どんなお店の LP か。例: 「日本のカフェ」)。指示文の最初に入れる */
    persona(): Promise<string>;
    /** スキーマどおりの答えを返す。失敗したら、利用者に見せられる文面の Error を投げる */
    generate<T>(input: {
      system: string;
      prompt: string;
      schema: ZodType<T>;
      schemaName: string;
      /** 待つ時間の上限(ミリ秒)・やめる合図(P11b のかんたん開設だけが付ける。付けなければ、これまでどおり) */
      timeoutMs?: number;
      signal?: AbortSignal;
    }): Promise<T>;
  };
  data: {
    /** お店のデータ。live = false は編集画面(地図を読み込まず、目印を出す) */
    load(ctx: { live: boolean }): Promise<LpData>;
    /** 公開ページを出したあとに呼ぶ(表示は待たせない)。needed = そのページが使っているデータ。古くなったデータの取り込み直しなどに使う */
    afterPublicView(needed: readonly LpSourceName[]): void;
    /** お店のデータに含まれる写真(いまは Instagram の投稿の写真だけ)。無ければ null */
    image(source: "instagram", id: string): Promise<{ contentType: string; data: Uint8Array } | null>;
    /**
     * 取り込んだ Instagram の投稿のうち、ids に合うものの文章(キャプション)。かんたん開設の AI の材料(P11b)。
     * 取り込んでいる投稿の中にあるものだけ(それ以外の ID は無視)・1 件ごとに maxChars 文字まで・ids の順。接続していなければ空
     */
    instagramCaptions(ids: readonly string[], maxChars: number): Promise<{ id: string; text: string }[]>;
  };
  /** サイトのアイコン(ファビコン。アプリの設定で変える)。公開ページが検索サービスにも取れる URL で出すのに使う */
  icon: {
    /** 設定で変えたアイコンの版(更新時刻)。未設定なら null */
    version(): Promise<string | null>;
    /** 設定で変えたアイコンの画像(PNG)。未設定なら null */
    image(): Promise<{ contentType: string; data: Uint8Array; version: string } | null>;
  };
  /** 載っているアプリについての決まった値 */
  site: LpSite;
  /** このアプリで使える LP の機能(使うたびに読む) */
  features(): Promise<LpFeatures>;
}

/** このアプリで使える LP の機能 */
export type LpFeatures = {
  /** LP 機能のオン・オフを持たない(いつもオン)。LP がアプリの中心のとき(このアプリ) */
  alwaysOn: boolean;
  /** このアプリが用意できるお店のデータ。使うデータがそろわない種類のセクションは、追加の画面に出さない */
  sources: readonly LpSourceName[];
  /** お店のデータを、別のアプリ(MyCRM)から取り込んでいる。画面の「どこで直すか」の案内の言い方が変わる */
  managedBy?: "mycrm";
  /** このアプリに予約のページがある(予約ボタンの行き先の既定)。無ければ、予約ボタンは外部の予約サイトか電話へ */
  webBooking: boolean;
};

/** 載っているアプリについての決まった値(関数ではないので、編集画面のブラウザ側からもそのまま読める。実装は src/lp/host/site.ts) */
export type LpSite = {
  /** お店のデータを直す場所(管理画面のページ)。編集画面の案内のリンクに使う */
  adminLinks: Record<LpAdminLink, { href: string; label: string }>;
};
