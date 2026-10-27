// 施術前の同意書(カラー剤のアレルギー・仕上がりなどの確認)。文面は設定で編集でき、署名はお客様が店のタブレットで行う

export type ConsentSettings = {
  title: string;
  body: string; // 本文(改行で段落)
  categories: string[]; // この分類のメニューを含む予約で同意書を必要とする(例: color)
};

export const DEFAULT_CONSENT: ConsentSettings = {
  title: "カラーリング施術 同意書",
  body: [
    "以下の内容をご確認のうえ、ご同意いただける場合はご署名をお願いいたします。",
    "",
    "1. カラー剤により、まれにかぶれ・かゆみ・赤みなどのアレルギー反応が起こることがあります。過去にヘアカラーで異常が出たことがある方、頭皮に傷・湿疹・炎症がある方、体調のすぐれない方は事前にお申し出ください。",
    "2. 施術中に違和感(しみる・かゆみ・痛み)を感じた場合は、すぐにスタッフへお知らせください。",
    "3. 髪の状態や履歴(ブリーチ・縮毛矯正・黒染めなど)により、仕上がりの色味・明るさが希望と異なる場合があります。",
    "4. 妊娠中・授乳中の方、持病や服薬中の薬がある方は事前にお申し出ください。",
    "5. 施術後、頭皮や髪に異常が出た場合は使用を中止し、医師にご相談ください。",
    "",
    "上記について説明を受け、理解・同意したうえで施術を希望します。",
  ].join("\n"),
  categories: ["color"],
};

export const MAX_SIGNATURE_BYTES = 200 * 1024;

/** この予約のメニューに、同意書が必要な分類が含まれるか */
export function needsConsent(menus: { category: string }[], categories: string[]): boolean {
  return menus.some((m) => categories.includes(m.category));
}

/** 署名画像(canvas の toDataURL)として妥当か: PNG の data URL で、サイズが上限内 */
export function isSignatureDataUrl(v: unknown): v is string {
  if (typeof v !== "string" || !v.startsWith("data:image/png;base64,")) return false;
  const b64 = v.slice("data:image/png;base64,".length);
  if (!/^[A-Za-z0-9+/]+=*$/.test(b64) || b64.length < 100) return false;
  return (b64.length * 3) / 4 <= MAX_SIGNATURE_BYTES;
}
