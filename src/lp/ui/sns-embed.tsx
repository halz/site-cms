"use client";

// SNS・動画の「外部の表示」1 つ(YouTube・X・TikTok・Instagram・Facebook・Threads の投稿や動画)。公開ページだけで使う(編集画面は何も読み込まず、view.tsx が目印の枠を出す)。
// 状態: link(リンクだけ。画面に近づく = 200px 手前で読み込みへ)→ consent(押してから表示。設定でオンのときと X)→ loading → ready / shown / failed(8 秒で失敗)。
//   ready = スクリプトで描く種類(X・Instagram・Threads・Facebook)で、外部の表示(iframe)が現れたことを確かめられた。
//   shown = iframe の種類(YouTube・TikTok)で、枠は読み込めたが、中身が出ているかは確かめられない(ふさがれても load は届く)。枠の下に、いつも「表示されないときは◯◯ で見る」の 1 行を出す。
// 同じスクリプトは、失敗してもページに 1 回だけ読む(あとの項目は、読み直さずに failed)。Threads は、最初の読み込みで、いま枠が出ている項目をまとめて読み込む(下の threads)。
// 外の通信は「読み込み」の状態に入ってから(consent の種類は、ボタンを押してから)。サーバーの HTML は link か consent の状態で、外の通信は無い。
// 外の通信の行き先は、core/sns.ts が ID から作り直した URL と、固定のスクリプト(SNS_SCRIPT_SRC)だけ。
import { type ReactNode, useCallback, useEffect, useRef, useState } from "react";
import { SNS_EMBED_HEIGHT, SNS_LABEL, SNS_LOAD_TIMEOUT_MS, SNS_ROOT_MARGIN, SNS_SCRIPT_SRC, SNS_TIKTOK_MAX_WIDTH, type SnsEmbed as Embed, snsEmbedHeight, snsEmbedPermalink } from "@/lp/core/sns";

type State = "link" | "consent" | "loading" | "ready" | "shown" | "failed";

/** 「◯◯の投稿を表示する」の「投稿」の部分 */
const NOUN = { youtube: "動画", tiktok: "動画", x: "投稿", instagram: "投稿", threads: "投稿", facebook: "ページ" } as const;

// ---- 外部のスクリプト(1 つの URL につき 1 回だけ読み込む。失敗した結果も覚えておき、読み直さない) ----
const scripts = new Map<string, Promise<void>>();
function loadScript(src: string): Promise<void> {
  const prev = scripts.get(src);
  if (prev) return prev;
  const p = new Promise<void>((resolve, reject) => {
    const el = document.createElement("script");
    el.src = src;
    el.async = true;
    el.onload = () => resolve();
    el.onerror = () => {
      el.remove();
      reject(new Error("script"));
    };
    document.body.appendChild(el);
  });
  scripts.set(src, p);
  return p;
}
/** そのページの Threads が全部なくなった(別のページへ移った)ときに、スクリプトの記録を消す。次のページでは、また 1 回読める */
function forgetScript(src: string) {
  scripts.delete(src);
  for (const el of Array.from(document.querySelectorAll("script"))) if (el.getAttribute("src") === src) el.remove();
}

// ---- Threads: ページに 1 回だけ、まとめて読み込む ----
// Threads のスクリプトは「読み込まれたとき」に、そのとき置いてある投稿を描く。あとから置いた分を描いてもらう入口が公開されていないので、
// 最初の 1 つが読み込みへ進むとき、いま枠が出ている(幅が 368px 以上の)Threads の項目をすべて同時に読み込みへ進め、スクリプトは 1 回だけ読む。
// その読み込みに入らなかった項目(枠が出ていなかった・あとから出てきた)は、リンクだけ(「Threads で見る」)のまま。読み直さない。
type Member = { box: () => HTMLElement | null; begin: () => void; close: () => void };
const threads = { started: false, members: new Set<Member>() };
const frameShown = (el: HTMLElement | null) => el !== null && el.getClientRects().length > 0;
/** 最初の読み込みを始める(2 回目以降は何もしない)。始めたら true */
function startThreads(self: Member): boolean {
  if (threads.started) return false;
  threads.started = true;
  for (const m of threads.members) {
    if (m === self || frameShown(m.box())) m.begin();
    else m.close();
  }
  return true;
}

type Win = { twttr?: { widgets?: { load?: (el?: Element) => void } }; instgrm?: { Embeds?: { process?: () => void } }; FB?: { XFBML?: { parse?: (el?: Element) => void } } };

/** 外部のスクリプトに描いてもらう元の要素を作る(ID から作り直した URL だけを使う。HTML 文字列は組み立てない) */
function fill(slot: HTMLElement, e: Embed) {
  const permalink = snsEmbedPermalink(e);
  slot.replaceChildren();
  if (!permalink) return;
  if (e.kind === "facebook") {
    const d = document.createElement("div");
    d.className = "fb-page";
    d.dataset.href = permalink;
    d.dataset.tabs = "timeline";
    d.dataset.width = "500";
    d.dataset.height = String(SNS_EMBED_HEIGHT.facebook);
    d.dataset.smallHeader = "true";
    d.dataset.adaptContainerWidth = "true";
    d.dataset.hideCover = "false";
    d.dataset.showFacepile = "false";
    slot.appendChild(d);
    if (!document.getElementById("fb-root")) {
      const root = document.createElement("div");
      root.id = "fb-root";
      document.body.appendChild(root);
    }
    return;
  }
  const q = document.createElement("blockquote");
  const a = document.createElement("a");
  a.href = permalink;
  q.appendChild(a);
  if (e.kind === "x") {
    q.className = "twitter-tweet";
    q.dataset.dnt = "true";
    q.dataset.conversation = "none";
  } else if (e.kind === "instagram") {
    q.className = "instagram-media";
    q.dataset.instgrmPermalink = permalink;
    q.dataset.instgrmVersion = "14";
  } else if (e.kind === "threads") {
    q.className = "text-post-media";
    q.dataset.textPostPermalink = permalink;
    q.dataset.textPostVersion = "0";
  }
  slot.appendChild(q);
}

/** スクリプトが読み込めたあと、いま置いた要素を描いてもらう */
function process(e: Embed, slot: HTMLElement) {
  const w = window as unknown as Win;
  try {
    if (e.kind === "x") w.twttr?.widgets?.load?.(slot);
    else if (e.kind === "instagram") w.instgrm?.Embeds?.process?.();
    else if (e.kind === "facebook") w.FB?.XFBML?.parse?.(slot);
  } catch {
    /* 描けなかったときは、8 秒の待ちで失敗の表示になる */
  }
}

const SCRIPT_KINDS = ["x", "instagram", "threads", "facebook"] as const;

export function SnsEmbed({ embed, link, title, consent, privacy }: { embed: Embed; link: string; title: string; consent: boolean; privacy?: ReactNode }) {
  const kind = embed.kind;
  const label = SNS_LABEL[kind];
  const [state, setState] = useState<State>(consent ? "consent" : "link");
  // Threads で、最初の読み込みに入らなかった(リンクだけにする)項目
  const [closed, setClosed] = useState(() => kind === "threads" && threads.started);
  const box = useRef<HTMLDivElement>(null);
  const slot = useRef<HTMLDivElement>(null);
  const me = useRef<Member | null>(null);
  const h = snsEmbedHeight(kind);

  // Threads: ページの全部の Threads を、まとめて読み込むために登録する
  useEffect(() => {
    if (kind !== "threads") return;
    const m: Member = {
      box: () => box.current,
      begin: () => setState((s) => (s === "link" || s === "consent" ? "loading" : s)),
      close: () => setClosed(true),
    };
    me.current = m;
    threads.members.add(m);
    return () => {
      threads.members.delete(m);
      if (threads.members.size === 0) {
        threads.started = false;
        forgetScript(SNS_SCRIPT_SRC.threads);
      }
    };
  }, [kind]);

  /** 読み込みへ進む。Threads は、ページの Threads をまとめて */
  const go = useCallback(() => {
    if (kind === "threads") {
      if (me.current) startThreads(me.current);
    } else setState("loading");
  }, [kind]);

  // link → loading: 画面に近づいたとき(200px 手前)。非表示の枠(Threads の狭いカード)は交わらないので、読み込まない
  useEffect(() => {
    if (state !== "link" || closed) return;
    const el = box.current;
    if (!el) return;
    if (typeof IntersectionObserver === "undefined") {
      // 古いブラウザ(画面への近づきを調べられない): 読み込みへ進む(Threads は、枠が出ているときだけ)
      const t = window.setTimeout(() => {
        if (kind !== "threads" || frameShown(el)) go();
      }, 0);
      return () => window.clearTimeout(t);
    }
    const io = new IntersectionObserver(
      (es) => {
        if (es.some((x) => x.isIntersecting)) go();
      },
      { rootMargin: SNS_ROOT_MARGIN },
    );
    io.observe(el);
    return () => io.disconnect();
  }, [state, closed, kind, go]);

  // loading: 8 秒で失敗。スクリプトで描く種類は、ここで外部のスクリプトを読む(同じものは 1 回だけ。読めなかったときは、読み直さずに failed)。iframe の種類は、iframe の load で shown になる(下の onLoad)
  useEffect(() => {
    if (state !== "loading") return;
    const timer = window.setTimeout(() => setState("failed"), SNS_LOAD_TIMEOUT_MS);
    let mo: MutationObserver | null = null;
    let alive = true;
    const el = slot.current;
    if (el && (SCRIPT_KINDS as readonly string[]).includes(kind)) {
      fill(el, embed);
      mo = new MutationObserver(() => {
        if (el.querySelector("iframe")) {
          window.clearTimeout(timer);
          setState("ready");
        }
      });
      mo.observe(el, { childList: true, subtree: true });
      const src = SNS_SCRIPT_SRC[kind as (typeof SCRIPT_KINDS)[number]];
      loadScript(src)
        .then(() => {
          if (alive) process(embed, el);
        })
        .catch(() => {
          if (alive) setState("failed");
        });
    }
    return () => {
      alive = false;
      window.clearTimeout(timer);
      mo?.disconnect();
    };
  }, [state, kind, embed]);

  // iframe の load は「枠が読み込めた」だけ(ふさがれた通信でも届く)。中身が出ているかは分からないので ready ではなく shown
  const framed = useCallback(() => setState((s) => (s === "loading" ? "shown" : s)), []);

  // Threads で、読み込みに入らなかった項目は、リンクだけ(押す前の確認も出さない)
  const view: State = closed && (state === "link" || state === "consent") ? "link" : state;
  const style = view === "ready" || view === "shown" || view === "failed" || h === null ? undefined : { minHeight: h };
  const iframe = view === "loading" || view === "ready" || view === "shown";
  const seeLabel = (
    <>
      {label} で見る<span className="lp-sns-sr">（別のタブで開きます）</span>
    </>
  );
  return (
    <>
      <div ref={box} className="lp-sns-emb" data-kind={kind} data-state={view} style={style}>
        {iframe && embed.kind === "youtube" && (
          <iframe src={embed.src} title={`YouTube の動画: ${title}`} referrerPolicy="strict-origin-when-cross-origin" allow="encrypted-media; picture-in-picture; fullscreen" allowFullScreen onLoad={framed} />
        )}
        {iframe && embed.kind === "tiktok" && (
          <iframe src={embed.src} title={`TikTok の動画: ${title}`} referrerPolicy="strict-origin-when-cross-origin" allow="fullscreen" allowFullScreen width={SNS_TIKTOK_MAX_WIDTH} height={SNS_EMBED_HEIGHT.tiktok} onLoad={framed} />
        )}
        {(SCRIPT_KINDS as readonly string[]).includes(kind) && <div ref={slot} className="lp-sns-slot" hidden={!iframe} />}
        {view === "link" && (
          <div className="lp-sns-fb">
            <a className="lp-sns-btn" data-quiet="" href={link} target="_blank" rel="noopener noreferrer">
              {seeLabel}
            </a>
          </div>
        )}
        {view === "consent" && (
          <div className="lp-sns-fb">
            <p>
              {label} の{NOUN[kind]}を表示すると、{label} があなたの閲覧情報を受け取ります。
            </p>
            <button type="button" className="lp-sns-btn" onClick={go}>
              {label} の{NOUN[kind]}を表示する
            </button>
            {privacy}
          </div>
        )}
        {view === "loading" && (
          <div className="lp-sns-load" role="status">
            {label} を読み込んでいます…
          </div>
        )}
        {view === "failed" && (
          <div className="lp-sns-fb" role="status">
            <p>表示できませんでした。ブラウザの設定やネットワークの状態で、{label} の表示がふさがれている可能性があります。</p>
            <a className="lp-sns-btn" data-quiet="" href={link} target="_blank" rel="noopener noreferrer">
              {seeLabel}
            </a>
          </div>
        )}
      </div>
      {view === "shown" && (
        <p className="lp-sns-shown">
          <span>表示されないときは</span>
          <a className="lp-sns-textlink" href={link} target="_blank" rel="noopener noreferrer">
            {seeLabel}
          </a>
        </p>
      )}
    </>
  );
}
