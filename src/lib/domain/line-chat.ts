// 公式 LINE アカウントの「チャット」(管理画面での 1:1 返信。通数制限の対象外)まわりの URL。
// 特定のお客様のチャットを直接開く URL や下書きを入れる API は公開されていないので、
// ここでは「チャット画面を開く」「お客様側のトークを開く」までを扱う。

const CHAT_HOSTS = ["chat.line.biz", "manager.line.biz"];

/** オーナーが設定で上書きできるチャット画面 URL の検証(LINE の管理画面ドメインだけ許可) */
export function isAllowedChatUrl(url: string): boolean {
  try {
    const u = new URL(url);
    return u.protocol === "https:" && CHAT_HOSTS.includes(u.hostname);
  } catch {
    return false;
  }
}

/** 管理画面のチャット一覧を開く URL。上書きがあればそれ、無ければベーシック ID から組み立て、それも無ければチャットのトップ */
export function chatManagerUrl(opts: { override?: string | null; basicId?: string | null }): string {
  if (opts.override && isAllowedChatUrl(opts.override)) return opts.override;
  if (opts.basicId) return `https://manager.line.biz/account/${encodeURIComponent(opts.basicId)}/chat`;
  return "https://chat.line.biz/";
}

/**
 * お客様側で公式アカウントのトークを開く URL(LINE URL スキーム)。
 * oaMessage は LINE 内から開いたときに本文を入力欄へ入れられる。本文なしなら友だち追加・トーク画面。
 * https://developers.line.biz/ja/docs/messaging-api/using-line-url-scheme/
 */
export function customerTalkUrl(basicId: string, text?: string): string {
  const id = encodeURIComponent(basicId.startsWith("@") ? basicId : `@${basicId}`);
  return text ? `https://line.me/R/oaMessage/${id}/?${encodeURIComponent(text)}` : `https://line.me/R/ti/p/${id}`;
}

/** お客様に送ってもらう一言(店側がチャット一覧で検索しやすいように予約番号を入れる) */
export function bookingPingText(reservationId: number): string {
  return `予約番号 ${reservationId} の予約リクエストを送りました。確認をお願いします。`;
}
