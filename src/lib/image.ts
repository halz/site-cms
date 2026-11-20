/** ブラウザで画像を長辺 max px の JPEG に縮小する(伝票写真の送信サイズを抑える) */
export async function resizeImage(file: Blob, max = 1600, quality = 0.85): Promise<Blob> {
  const url = URL.createObjectURL(file);
  try {
    const img = new Image();
    img.decoding = "async";
    img.src = url;
    await img.decode();
    const scale = Math.min(1, max / Math.max(img.naturalWidth, img.naturalHeight));
    const w = Math.round(img.naturalWidth * scale);
    const h = Math.round(img.naturalHeight * scale);
    const canvas = document.createElement("canvas");
    canvas.width = w;
    canvas.height = h;
    const ctx = canvas.getContext("2d");
    if (!ctx) return file;
    ctx.fillStyle = "#fff";
    ctx.fillRect(0, 0, w, h);
    ctx.drawImage(img, 0, 0, w, h);
    return await new Promise<Blob>((resolve) => canvas.toBlob((b) => resolve(b ?? file), "image/jpeg", quality));
  } finally {
    URL.revokeObjectURL(url);
  }
}

/** ブラウザで画像を中央の正方形に切り抜き、size×size の PNG にする(サイトのアイコン用。SVG・ICO も PNG にそろえる) */
export async function toSquarePng(file: Blob, size = 192): Promise<Blob> {
  const url = URL.createObjectURL(file);
  try {
    const img = new Image();
    img.decoding = "async";
    img.src = url;
    await img.decode();
    // SVG は幅・高さが無いと 0 になることがあるので、そのときは size で描く
    const w = img.naturalWidth || size;
    const h = img.naturalHeight || size;
    // 短い辺を size に合わせて中央に置く(はみ出た分が切れる)。SVG は切り出し元の指定がずれるため、拡大縮小だけで描く
    const scale = size / Math.min(w, h);
    const dw = w * scale;
    const dh = h * scale;
    const canvas = document.createElement("canvas");
    canvas.width = size;
    canvas.height = size;
    const ctx = canvas.getContext("2d");
    if (!ctx) throw new Error("canvas");
    ctx.imageSmoothingQuality = "high";
    ctx.drawImage(img, (size - dw) / 2, (size - dh) / 2, dw, dh);
    return await new Promise<Blob>((resolve, reject) => canvas.toBlob((b) => (b ? resolve(b) : reject(new Error("toBlob"))), "image/png"));
  } finally {
    URL.revokeObjectURL(url);
  }
}
