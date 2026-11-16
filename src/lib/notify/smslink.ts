// SMSLINK の API 版「CPaaS NOW」で SMS を送る・結果を取る
// https://api-docs.cpaasnow.com/ (認証は Authorization: Bearer <API トークン>、JSON、HTTP/1.1)

export type SmsEndpoint = { baseUrl: string; token: string };

export type SmsSendResult = { ok: true; deliveryOrderId: number } | { ok: false; error: string };

export type SmsDelivery = {
  deliveryOrderId: number;
  status: "accepted" | "dispatching" | "dispatched" | "delivered" | "failed";
  carrier: string | null;
  usageCount: number | null;
  deliveredAt: string | null;
  errorCode: string | null;
  errorMessage: string | null;
};

/** API のエラーを、オーナーが次に何をすればいいか分かる日本語にする */
export function smsApiErrorMessage(status: number, detail = ""): string {
  if (status === 400) return `送信内容に誤りがあります（宛先の番号・本文を確認してください）${detail ? `: ${detail.slice(0, 160)}` : ""}`;
  if (status === 401) return "API トークンが正しくありません（設定 → SMS 連携を確認してください）";
  if (status === 403) return "SMSLINK 側で許可されていない接続です（IP アドレスの制限を使っていないか確認してください）";
  if (status === 429) return "送信の回数制限を超えました。少し待ってからもう一度お試しください";
  if (status === 503) return "SMSLINK がメンテナンス中です。時間をおいてお試しください";
  if (status === 0) return "SMSLINK に接続できませんでした（環境・URL を確認してください）";
  return `送信に失敗しました（${status}${detail ? `: ${detail.slice(0, 120)}` : ""}）`;
}

const headers = (token: string) => ({ Authorization: `Bearer ${token}`, "Content-Type": "application/json", Accept: "application/json" });

/** SMS 配信登録(POST /api/v1/short_messages)。受け付けられれば配信オーダー ID が返る */
export async function sendSms(ep: SmsEndpoint, to: string, text: string, userReference?: string): Promise<SmsSendResult> {
  try {
    const res = await fetch(`${ep.baseUrl}/api/v1/short_messages`, {
      method: "POST",
      headers: headers(ep.token),
      body: JSON.stringify({ to, text, ...(userReference ? { user_reference: userReference } : {}) }),
      signal: AbortSignal.timeout(15_000),
    });
    const body = await res.text();
    if (!res.ok) return { ok: false, error: smsApiErrorMessage(res.status, body) };
    const data = JSON.parse(body) as { delivery_order_id?: number };
    if (typeof data.delivery_order_id !== "number") return { ok: false, error: "SMSLINK からの応答を読み取れませんでした" };
    return { ok: true, deliveryOrderId: data.delivery_order_id };
  } catch (e) {
    console.error("SMS の送信に失敗", e);
    return { ok: false, error: smsApiErrorMessage(0) };
  }
}

type ApiDelivery = {
  status: SmsDelivery["status"];
  carrier?: string;
  usage_count?: number;
  delivered_at?: string | null;
  error?: { code?: string; message?: string } | null;
};

/** 配信オーダーの中身(1 件の SMS)を共通の形に */
export function toDelivery(orderId: number, d: ApiDelivery | undefined, orderStatus?: string): SmsDelivery {
  const status = d?.status ?? (orderStatus === "completed" ? "delivered" : orderStatus === "failed" ? "failed" : "accepted");
  return {
    deliveryOrderId: orderId,
    status,
    carrier: d?.carrier ?? null,
    usageCount: typeof d?.usage_count === "number" ? d.usage_count : null,
    deliveredAt: d?.delivered_at ?? null,
    errorCode: d?.error?.code ?? null,
    errorMessage: d?.error?.message ?? null,
  };
}

/** SMS 配信結果取得(GET /api/v1/short_messages?delivery_order_ids=…)。100 件まで */
export async function fetchSmsResults(ep: SmsEndpoint, orderIds: number[]): Promise<SmsDelivery[] | { error: string }> {
  if (!orderIds.length) return [];
  try {
    const res = await fetch(`${ep.baseUrl}/api/v1/short_messages?delivery_order_ids=${orderIds.slice(0, 100).join(",")}`, {
      headers: headers(ep.token),
      signal: AbortSignal.timeout(15_000),
    });
    const body = await res.text();
    if (!res.ok) return { error: smsApiErrorMessage(res.status, body) };
    type Orders = { delivery_orders?: { id: number; status: string; deliveries?: ApiDelivery[] }[] };
    // リファレンスの例は配列で包まれているので、どちらの形でも読む
    const parsed = JSON.parse(body) as Orders | Orders[];
    const data = Array.isArray(parsed) ? (parsed[0] ?? {}) : parsed;
    return (data.delivery_orders ?? []).map((o) => toDelivery(o.id, o.deliveries?.[0], o.status));
  } catch (e) {
    console.error("SMS の結果取得に失敗", e);
    return { error: smsApiErrorMessage(0) };
  }
}
