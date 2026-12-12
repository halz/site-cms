/**
 * ページ上の欄を、キャンバスの「見える所」へ出す(一覧の行から欄へ移るとき)。
 *
 * 見える所 = キャンバス(スクロールする枠)の中から、上に張り付く帯(見本の案内の帯・ページのヘッダー・選んだセクションの操作の帯)と、
 * 下に張り付く帯(画面に固定する予約ボタンの帯)を除いた所。右のパネル・スマホの下のパネル・編集画面の上の帯は、キャンバスの外なので最初から入らない。
 * 張り付く帯の大きさはページごとに違うので、欄の中央の点を elementFromPoint で確かめ、別の物が出たら、その物の分だけ見える所を狭めて、もう一度出す。
 * 1 フレームに 1 回ずつ呼ぶ(固定の待ちは使わない)。動かしたとき・見える所を直したときは false、動かす必要が無く欄の中央が見えているときだけ true を返す。
 * 動かすのは即座に(なめらかにしない)。なめらかなスクロールだと、動いている途中の位置で確かめることになり、最後に外れることがあるため。
 */

/** 欄に重なって見えなくしうる、張り付く物 */
const OBSTACLE = ".lp-fixed-bar, .lp-fixed-side, .lp-header, [data-lp-opsbar], [data-testid=sample-banner]";
const MARGIN = 8;

export function createReveal(el: HTMLElement): () => boolean {
  const inset = { top: 0, bottom: 0 };
  let init = false;
  return () => {
    const sc = el.closest<HTMLElement>("[data-lp-canvas]");
    if (!sc || !el.isConnected) return true;
    const sr = sc.getBoundingClientRect();
    if (!init) {
      init = true;
      const banner = sc.querySelector<HTMLElement>("[data-testid=sample-banner]")?.getBoundingClientRect();
      if (banner && banner.height > 0) inset.top = Math.max(0, banner.bottom - sr.top);
      const bar = sc.querySelector<HTMLElement>(".lp-fixed-bar")?.getBoundingClientRect();
      if (bar && bar.height > 0 && bar.top < sr.bottom) inset.bottom = Math.max(0, sr.bottom - bar.top);
    }
    const r = el.getBoundingClientRect();
    const top = sr.top + inset.top;
    const bottom = sr.bottom - inset.bottom;
    const room = bottom - top - MARGIN * 2;
    // 見える所より高い欄(長い文章)は、先頭の行が見えていればよい
    const tall = r.height > room;
    const line = Math.min(r.height, parseFloat(getComputedStyle(el).lineHeight) || 24);
    const probeY = tall ? r.top + line / 2 : r.top + r.height / 2;
    const inView = tall ? r.top >= top + MARGIN / 2 && r.top + line <= bottom : r.top >= top && r.bottom <= bottom;
    if (!inView) {
      const want = tall ? top + MARGIN : top + MARGIN + (room - r.height) / 2;
      const next = Math.max(0, Math.min(sc.scrollHeight - sc.clientHeight, sc.scrollTop + (r.top - want)));
      if (Math.abs(next - sc.scrollTop) >= 1) {
        sc.scrollTo({ top: next, behavior: "instant" });
        return false;
      }
      // これ以上動かせない(ページの端): このまま見えるかを確かめる
    }
    const x = Math.min(sr.right - 1, Math.max(sr.left + 1, r.left + r.width / 2));
    const hit = document.elementFromPoint(x, probeY);
    if (hit && el.contains(hit)) return true;
    const ob = hit?.closest<HTMLElement>(OBSTACLE) ?? null;
    if (!ob || el.contains(ob)) return false;
    const o = ob.getBoundingClientRect();
    // 隠している物が欄の中央より上にあれば上の余白、下なら下の余白を増やして、出し直す
    if ((o.top + o.bottom) / 2 < probeY) inset.top = Math.min(sr.height * 0.4, Math.max(inset.top, o.bottom - sr.top + MARGIN));
    else inset.bottom = Math.min(sr.height * 0.4, Math.max(inset.bottom, sr.bottom - o.top + MARGIN));
    return false;
  };
}
