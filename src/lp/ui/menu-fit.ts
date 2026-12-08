// メニューを開いたまま、幅が「横並び」の側へ広がったかを見る(lp-header.tsx が使う)。
// 横並びの幅では、メニューのボタンが CSS(コンテナクエリ)で隠れる。React の状態(menu)は開いたままなので、そのままだと
// 見えないメニューのために、本文の inert とフォーカスの制御が残る。幅の変化は、ウィンドウでも編集画面のキャンバスでも、LP の外枠の大きさで見る。
// 画面の部品を読まない形にして、ブラウザが無くてもテストできるようにしてある

export type MenuFitEnv = {
  observe: (el: Element, cb: () => void) => () => void;
  /** 要素が CSS で隠れているか(display: none) */
  hidden: (el: Element) => boolean;
};

/** ブラウザの実装 */
export const browserMenuFitEnv: MenuFitEnv | null =
  typeof ResizeObserver === "undefined" || typeof getComputedStyle === "undefined"
    ? null
    : {
        observe: (el, cb) => {
          const ro = new ResizeObserver(cb);
          ro.observe(el);
          return () => ro.disconnect();
        },
        hidden: (el) => getComputedStyle(el).display === "none",
      };

/**
 * root(LP の外枠)の大きさが変わるたびに、ボタンが隠れていないかを見る。隠れていたら onHidden。止めるときは戻り値を呼ぶ。
 * 始めた時点でも 1 回見る
 */
export function watchMenuButton(root: Element, button: () => Element | null, onHidden: () => void, env: MenuFitEnv | null = browserMenuFitEnv): () => void {
  if (!env) return () => {};
  const check = () => {
    const b = button();
    if (b && env.hidden(b)) onHidden();
  };
  const stop = env.observe(root, check);
  check();
  return stop;
}
