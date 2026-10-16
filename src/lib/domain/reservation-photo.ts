// 予約の参考画像の決まりごと(ブラウザとサーバーの両方で使う)

export const PHOTO_TYPES = ["image/jpeg", "image/png", "image/webp"] as const;
export const MAX_PHOTOS_PER_RESERVATION = 5;
export const MAX_PHOTOS_AT_BOOKING = 3;
export const MAX_PHOTO_BYTES = 4 * 1024 * 1024;

/** 追加できなければ理由を返す */
export function photoProblem(file: { type: string; size: number }, existingCount: number): string | null {
  if (!(PHOTO_TYPES as readonly string[]).includes(file.type)) return "JPEG / PNG / WebP の画像を選んでください";
  if (file.size === 0) return "画像が空です";
  if (file.size > MAX_PHOTO_BYTES) return "画像は 1 枚 4MB までです";
  if (existingCount >= MAX_PHOTOS_PER_RESERVATION) return `写真は 1 件のご予約につき ${MAX_PHOTOS_PER_RESERVATION} 枚までです`;
  return null;
}
