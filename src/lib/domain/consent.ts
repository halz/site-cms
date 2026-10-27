// 施術前の同意書(カラー剤のアレルギー・パーマなどの確認)。種類ごとに文面とメニューを紐付け、署名はお客様が店のタブレットで行う

export type ConsentType = {
  id: string; // 署名記録の紐付けキー(作成時に採番。編集しても変わらない)
  title: string;
  body: string; // 本文(改行で段落)
  menuIds: number[]; // この同意書が必要なメニュー
};

export type ConsentSettings = { types: ConsentType[] };

export const MAX_CONSENT_TYPES = 10;
export const MAX_SIGNATURE_BYTES = 200 * 1024;

const COLOR_BODY = [
  "以下の内容をご確認のうえ、ご同意いただける場合はご署名をお願いいたします。",
  "",
  "1. カラー剤により、まれにかぶれ・かゆみ・赤みなどのアレルギー反応が起こることがあります。過去にヘアカラーで異常が出たことがある方、頭皮に傷・湿疹・炎症がある方、体調のすぐれない方は事前にお申し出ください。",
  "2. 施術中に違和感(しみる・かゆみ・痛み)を感じた場合は、すぐにスタッフへお知らせください。",
  "3. 髪の状態や履歴(ブリーチ・縮毛矯正・黒染めなど)により、仕上がりの色味・明るさが希望と異なる場合があります。",
  "4. 妊娠中・授乳中の方、持病や服薬中の薬がある方は事前にお申し出ください。",
  "5. 施術後、頭皮や髪に異常が出た場合は使用を中止し、医師にご相談ください。",
  "",
  "上記について説明を受け、理解・同意したうえで施術を希望します。",
].join("\n");

/** 既定: カラーの同意書 1 種類(メニューは設定画面で紐付ける) */
export const DEFAULT_CONSENT_TYPES: ConsentType[] = [{ id: "color", title: "カラーリング施術 同意書", body: COLOR_BODY, menuIds: [] }];

export const newConsentTypeId = () => `c_${Date.now().toString(36)}${Math.random().toString(36).slice(2, 6)}`;

/** 保存されている種類を安全な形に正規化する(壊れた値は捨てる) */
export function normalizeConsentTypes(raw: unknown): ConsentType[] {
  if (!Array.isArray(raw)) return DEFAULT_CONSENT_TYPES;
  const out: ConsentType[] = [];
  const seen = new Set<string>();
  for (const t of raw) {
    if (!t || typeof t !== "object") continue;
    const r = t as Record<string, unknown>;
    const id = typeof r.id === "string" && /^[\w-]{1,40}$/.test(r.id) ? r.id : "";
    const title = typeof r.title === "string" ? r.title.trim().slice(0, 80) : "";
    const body = typeof r.body === "string" ? r.body.trim().slice(0, 5000) : "";
    if (!id || !title || !body || seen.has(id)) continue;
    const menuIds = Array.isArray(r.menuIds) ? [...new Set(r.menuIds.filter((m): m is number => Number.isInteger(m) && (m as number) > 0))] : [];
    seen.add(id);
    out.push({ id, title, body, menuIds });
    if (out.length >= MAX_CONSENT_TYPES) break;
  }
  return out;
}

/** この予約のメニューに紐付く同意書の種類(必要なもの) */
export function requiredConsentTypes(menus: { menuId: number | null }[], types: ConsentType[]): ConsentType[] {
  const ids = new Set(menus.map((m) => m.menuId).filter((x): x is number => x != null));
  return types.filter((t) => t.menuIds.some((id) => ids.has(id)));
}

/** 必要な種類のうち、まだ署名が無いもの */
export function missingConsentTypes(menus: { menuId: number | null }[], types: ConsentType[], signedTypeIds: string[]): ConsentType[] {
  const signed = new Set(signedTypeIds);
  return requiredConsentTypes(menus, types).filter((t) => !signed.has(t.id));
}

/** 署名画像(canvas の toDataURL)として妥当か: PNG の data URL で、サイズが上限内 */
export function isSignatureDataUrl(v: unknown): v is string {
  if (typeof v !== "string" || !v.startsWith("data:image/png;base64,")) return false;
  const b64 = v.slice("data:image/png;base64,".length);
  if (!/^[A-Za-z0-9+/]+=*$/.test(b64) || b64.length < 100) return false;
  return (b64.length * 3) / 4 <= MAX_SIGNATURE_BYTES;
}
