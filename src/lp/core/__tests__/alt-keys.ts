// 「写真の説明」の欄(alt)は、あとから足した項目。古い保存値を読むと、空の値("")で加わる。
// 互換の確かめでは、その空の項目だけを除いて比べる(それ以外の項目・値が変わっていないことを固定する)
export const ALT_KEYS: ReadonlySet<string> = new Set(["alt", "imageAlt", "photoAlt", "imageBeforeAlt"]);

/** 空の「写真の説明」の項目を取り除いた写し(中身が入っている説明は残す) */
export function withoutEmptyAlt<T>(v: T): T {
  if (Array.isArray(v)) return v.map(withoutEmptyAlt) as T;
  if (v && typeof v === "object") {
    return Object.fromEntries(Object.entries(v as Record<string, unknown>).filter(([k, x]) => !(ALT_KEYS.has(k) && x === "")).map(([k, x]) => [k, withoutEmptyAlt(x)])) as T;
  }
  return v;
}
