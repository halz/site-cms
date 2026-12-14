"use client";

import { createContext, type ReactNode, useContext, useId, useRef, useState } from "react";
import { ChevronDown, ChevronUp, ImageIcon, PlusIcon, resizeImage, TrashIcon } from "@/lp/host/ui";
import { autoEyebrow } from "@/lp/core/chapters";
import type { LpButton, LpLinkData, LpSectionType } from "@/lp/core/doc";
import { clipChars, EYEBROW_MAX } from "@/lp/core/kit";
import { phoneDigits } from "@/lp/core/phone";
import type { ListDef } from "@/lp/core/section-def";
import { pageHrefId, parseRich } from "@/lp/core/rich";
import { ALT_MAX, fieldDomId } from "@/lp/core/seo-alt";
import { uploadImage } from "./actions";
import { AiDraftButton, AiDraftSharedNotes } from "./ai-draft";
import type { LinkPage } from "./rich-toolbar";

// サイドバーの入力欄(セクションの「内容」タブで使う)

/**
 * 英字の小見出し(eyebrow)の欄。空のままなら、種類から自動で補う(新方式のページ。core/chapters.ts)ので、自動で入る文字を薄い文字(placeholder)で見せる。
 * 新しい種類(料金・基本情報など)と、従来の種類で、同じ欄・同じ上限(24 字)を使う
 */
export function EyebrowField({ type, value, onChange }: { type: LpSectionType; value: string; onChange: (v: string) => void }) {
  const auto = autoEyebrow(type);
  return <TextField label="英字の小見出し" value={value} maxLength={EYEBROW_MAX} placeholder={auto ?? undefined} onChange={onChange} hint="空のままなら自動で入ります。日本語など好きな文字にも変えられます。" />;
}

/** このサイトのページ(リンク先に選べるもの)。サイドバーの文章の欄の下の「リンクの一覧」(PageLinkList)が、ページの名前を引くのに使う。無いとき(null)は一覧を出さない */
export const LinkPagesContext = createContext<readonly LinkPage[] | null>(null);

/**
 * P8 の前の修正 F12: 文章の欄の「[ご予約](page:1)」は、欄の中では記号のまま(保存値・欄の文字は変えない)。欄の下に、リンク 1 つにつき 1 行の読み取り専用の一覧を足す:
 * 「ご予約」→ トップ / ページが無いときは「ご予約」→ ⚠ リンク先のページが見つかりません(⚠ と文字は --danger)。このサイトのページへのリンクが 1 つも無い欄には、何も出さない
 */
export function PageLinkList({ value }: { value: string }) {
  const pages = useContext(LinkPagesContext);
  if (!pages || !value.includes("page:")) return null;
  const rows: { text: string; page: LinkPage | null }[] = [];
  for (const n of parseRich(value)) {
    if (n.t !== "link") continue;
    const id = pageHrefId(n.href);
    if (id === null) continue;
    rows.push({ text: n.c.map((c) => c.s).join(""), page: pages.find((p) => p.id === id) ?? null });
  }
  if (!rows.length) return null;
  return (
    <ul className="mt-1.5 space-y-0.5 text-[12px] leading-relaxed text-soft" data-lp-link-list>
      {rows.map((r, i) => (
        <li key={i}>
          「{r.text}」→{" "}
          {r.page ? (
            r.page.title || (r.page.isHome ? "トップ" : r.page.slug)
          ) : (
            <span className="text-danger">
              <span aria-hidden>⚠ </span>リンク先のページが見つかりません
            </span>
          )}
        </li>
      ))}
    </ul>
  );
}

export function TextField({
  label,
  value,
  onChange,
  multiline = false,
  rows = 3,
  placeholder,
  maxLength,
  maxChars,
  hint,
  fieldId,
}: {
  label: string;
  value: string;
  onChange: (v: string) => void;
  multiline?: boolean;
  rows?: number;
  placeholder?: string;
  maxLength?: number;
  /** 文字単位の上限(「𠮷」や絵文字を 2 と数えない。超えた分は入れない)。maxLength の代わりに使う */
  maxChars?: number;
  hint?: string;
  /** 「直す」で、この欄に直接フォーカスを当てるための id(fieldDomId)。省略すると自動の id */
  fieldId?: string;
}) {
  const auto = useId();
  const id = fieldId ?? auto;
  const change = (v: string) => onChange(maxChars === undefined ? v : clipChars(v, maxChars));
  return (
    <div>
      <label className="label" htmlFor={id}>
        {label}
      </label>
      {multiline ? (
        <textarea id={id} className="field" rows={rows} value={value} maxLength={maxLength} placeholder={placeholder} onChange={(e) => change(e.target.value)} />
      ) : (
        <input id={id} className="field" value={value} maxLength={maxLength} placeholder={placeholder} onChange={(e) => change(e.target.value)} />
      )}
      {multiline && <PageLinkList value={value} />}
      {hint && <p className="mt-1.5 text-[12px] leading-relaxed text-soft">{hint}</p>}
    </div>
  );
}

/** 写真の説明の欄の案内(1 か所で使う文。ギャラリーは、写真の並びの上に 1 回だけ出す) */
export const ALT_HINT = "検索や読み上げのために使います。画面には出ません。空のままなら、近くの文字を使います";

/** 写真の説明の欄(写真の下に置く)。空のままなら、近くの文字(名前・見出しなど)を使う。path = 内容(props)の中の場所(例: "items.2.imageAlt") */
export function PhotoAltField({ sectionId, path, value, onChange }: { sectionId: string; path: string; value: string; onChange: (v: string) => void }) {
  const fieldId = fieldDomId(sectionId, path);
  return (
    <div>
      <TextField label="写真の説明" value={value} maxChars={ALT_MAX} placeholder="例: 窓際の席" hint={ALT_HINT} fieldId={fieldId} onChange={onChange} />
      <AiDraftButton target={{ kind: "alt", sectionId, altPath: path }} value={value} fieldId={fieldId} what="写真の説明" />
    </div>
  );
}

export function Toggle({ label, checked, onChange, hint }: { label: string; checked: boolean; onChange: (v: boolean) => void; hint?: string }) {
  return (
    <label className="flex items-start gap-2 text-[13px]">
      <input type="checkbox" checked={checked} onChange={(e) => onChange(e.target.checked)} className="mt-0.5 size-4 accent-[var(--accent)]" />
      <span>
        {label}
        {hint && <span className="block text-[12px] leading-relaxed text-soft">{hint}</span>}
      </span>
    </label>
  );
}

/** 選択肢から 1 つ選ぶ(サイドバーの入力欄) */
export function SelectField({ label, value, options, onChange, hint }: { label: string; value: string; options: { value: string; label: string }[]; onChange: (v: string) => void; hint?: string }) {
  const id = useId();
  return (
    <div>
      <label className="label" htmlFor={id}>
        {label}
      </label>
      <select id={id} className="field max-sm:min-h-11" value={value} onChange={(e) => onChange(e.target.value)}>
        {options.map((o) => (
          <option key={o.value} value={o.value}>
            {o.label}
          </option>
        ))}
      </select>
      {hint && <p className="mt-1.5 text-[12px] leading-relaxed text-soft">{hint}</p>}
    </div>
  );
}

const KIND_LABELS: Record<LpButton["kind"], string> = {
  booking: "予約・問い合わせ先へ",
  tel: "お店に電話をかける",
  url: "ほかのページへ（URL）",
  instagram: "Instagram（接続したアカウント）",
  map: "Google マップ（お店までの経路）",
};
/** Instagram・Google の行き先は、選択肢の中でまとめて見せる */
const KIND_GROUPS: { label: string; kinds: LpButton["kind"][] }[] = [
  { label: "お店", kinds: ["booking", "tel", "url"] },
  { label: "Instagram・Google", kinds: ["instagram", "map"] },
];

/** ボタンの文字と行き先 */
export function ButtonField({ value, onChange, data }: { value: LpButton; onChange: (path: "label" | "kind" | "url", v: string) => void; data: LpLinkData }) {
  const id = useId();
  const hasPhone = phoneDigits(data.shop.phone) !== "";
  const note =
    value.kind === "booking" && !data.booking.enabled
      ? hasPhone
        ? "予約ボタンの行き先が未設定のため、いまは「電話をかける」ボタンとして表示されます（行き先は、設定 → 店舗情報 のサイトの設定で入れられます）。"
        : "予約ボタンの行き先も、お店の電話番号も未設定のため、ボタンは表示されません（設定 → 店舗情報）。"
      : value.kind === "tel" && !hasPhone
        ? "お店の電話番号が未設定のため、ボタンは表示されません（設定 → 店舗情報）。"
        : value.kind === "url" && !value.url.trim()
          ? "URL を入力するとボタンが表示されます。"
          : value.kind === "instagram" && !data.instagram
            ? "お店の Instagram が未設定のため、ボタンは表示されません（設定 → Instagram 連携 でアカウント名を入れてください）。"
            : value.kind === "map" && !data.map?.directionsUrl
              ? "お店の住所が未設定のため、ボタンは表示されません（設定 → 店舗情報）。"
              : null;
  const dest =
    value.kind === "instagram" && data.instagram ? `@${data.instagram.username} のプロフィールが開きます。` : value.kind === "map" && data.map?.directionsUrl ? "Google マップで、お店までの経路が開きます。" : null;
  return (
    <fieldset className="space-y-3 rounded-lg border border-border p-3">
      <legend className="px-1 text-[12px] text-soft">ボタン</legend>
      <TextField label="ボタンの文字" value={value.label} maxLength={40} onChange={(v) => onChange("label", v)} placeholder="例: ご予約はこちら" hint="空にするとボタンを出しません。" />
      <div>
        <label className="label" htmlFor={id}>
          押したときの行き先
        </label>
        <select id={id} className="field max-sm:min-h-11" value={value.kind} onChange={(e) => onChange("kind", e.target.value)}>
          {KIND_GROUPS.map((g) => (
            <optgroup key={g.label} label={g.label}>
              {g.kinds.map((k) => (
                <option key={k} value={k}>
                  {KIND_LABELS[k]}
                </option>
              ))}
            </optgroup>
          ))}
        </select>
      </div>
      {value.kind === "url" && (
        <TextField label="URL" value={value.url} maxLength={500} onChange={(v) => onChange("url", v)} placeholder="https://… または #menu" hint="Instagram やホットペッパーなど、ほかのページへ移ります（別のタブで開きます）。" />
      )}
      {dest && <p className="text-[12px] leading-relaxed text-soft">{dest}</p>}
      {note && <p className="text-[12px] leading-relaxed text-warning">{note}</p>}
    </fieldset>
  );
}

/**
 * 写真 1 枚を保存する(ブラウザで長辺 1920px の JPEG に縮小してから送る)。画面の上の差し替え(direct-edit.tsx)も、サイドバーと同じこの道を通る
 * (形式・大きさ・枚数の上限の確かめは、サーバーの uploadImage)。保存できた URL か、理由を返す
 */
export async function uploadLpPhoto(pageId: number, file: File): Promise<{ url: string } | { error: string }> {
  // 写真を読めない(縮小できない)のと、通信・サーバーで保存できないのは、直し方が違うので、理由を分ける
  let blob: Blob;
  try {
    blob = await resizeImage(file, 1920, 0.85);
  } catch {
    return { error: "写真を読み込めませんでした。別の写真でお試しください" };
  }
  try {
    const fd = new FormData();
    fd.append("file", blob, "photo.jpg");
    const r = await uploadImage(pageId, fd);
    return "error" in r ? { error: r.error } : { url: r.url };
  } catch {
    return { error: "通信がうまくいかず、保存できませんでした。もう一度お試しください" };
  }
}

/** 写真を保存する。保存できた URL を渡す(失敗は error に理由) */
export function useLpImageUpload(pageId: number) {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  async function upload(file: File): Promise<string | null> {
    const r = await uploadLpPhoto(pageId, file);
    if ("error" in r) {
      setError(r.error);
      return null;
    }
    return r.url;
  }
  /** 選んだファイルを順に保存する */
  async function uploadAll(files: File[], onEach: (url: string) => void) {
    setBusy(true);
    setError(null);
    try {
      for (const f of files) {
        const url = await upload(f);
        if (url) onEach(url);
      }
    } finally {
      setBusy(false);
    }
  }
  return { busy, error, uploadAll };
}

export const IMAGE_ACCEPT = "image/jpeg,image/png,image/webp,image/heic,image/heif";

/** 写真を選ぶ(1 枚) */
export function ImageField({ pageId, value, onChange, hint, compact = false }: { pageId: number; value: string | null; onChange: (url: string | null) => void; hint?: string; compact?: boolean }) {
  const input = useRef<HTMLInputElement>(null);
  const { busy, error, uploadAll } = useLpImageUpload(pageId);
  const upload = (file: File) =>
    uploadAll([file], onChange).finally(() => {
      if (input.current) input.current.value = "";
    });

  return (
    <div className="space-y-2">
      {!compact && <p className="label mb-0">写真</p>}
      <div className={`relative flex items-center justify-center overflow-hidden rounded-lg border border-border bg-muted ${compact ? "size-20" : "aspect-[16/10]"}`}>
        {value ? (
          // eslint-disable-next-line @next/next/no-img-element -- アップロードした写真の確認
          <img src={value} alt="選んだ写真" className="size-full object-cover" />
        ) : (
          <span className="flex flex-col items-center gap-1.5 text-[12px] text-subtle">
            <ImageIcon className="size-5" />
            {!compact && "写真はまだありません"}
          </span>
        )}
        {busy && <span className="absolute inset-0 flex items-center justify-center bg-background/70 text-[13px]">保存中…</span>}
      </div>
      <div className="flex flex-wrap gap-1.5">
        <button type="button" className="btn-secondary max-sm:h-11" disabled={busy} onClick={() => input.current?.click()}>
          <ImageIcon />
          {value ? "写真を変える" : "写真を選ぶ"}
        </button>
        {value && (
          <button type="button" className="btn-ghost max-sm:h-11" disabled={busy} onClick={() => onChange(null)}>
            <TrashIcon />
            写真を外す
          </button>
        )}
      </div>
      <input
        ref={input}
        type="file"
        accept={IMAGE_ACCEPT}
        className="hidden"
        aria-label="写真を選ぶ"
        onChange={(e) => {
          const f = e.target.files?.[0];
          if (f) void upload(f);
        }}
      />
      {hint && <p className="text-[12px] leading-relaxed text-soft">{hint}</p>}
      {error && <p className="text-[12px] leading-relaxed text-danger">{error}</p>}
    </div>
  );
}

export type ListFieldDef = { key: string; label: string; multiline?: boolean; rows?: number; maxLength?: number; placeholder?: string; hint?: string };

/**
 * 一覧の編集(選ばれる理由・お客様の声・よくある質問など)。項目ごとに入力欄を並べ、追加・上下の移動・削除ができる。
 * 文字の入力は onText(項目の番号, 項目名, 値)、並びの変更は onItems(新しい一覧)
 */
export function ListEditor<T extends Record<string, unknown>>({
  items,
  list,
  itemLabel,
  addLabel,
  fields,
  newItem,
  onText,
  onItems,
  extra,
}: {
  items: T[];
  /** 一覧の定義(上限・新しい項目。セクションの定義 lists と同じ値を使う) */
  list: ListDef;
  itemLabel: (i: number) => string;
  addLabel: string;
  fields: ListFieldDef[];
  /** 新しい項目を、定義の create ではなく、場面で決めたいとき */
  newItem?: () => T;
  onText: (i: number, key: string, v: string) => void;
  onItems: (items: T[]) => void;
  /** 項目ごとに、文字の欄のあとへ足す欄(切り替え・選択・写真など) */
  extra?: (item: T, i: number) => ReactNode;
}) {
  const max = list.max;
  const create = newItem ?? (list.create as (() => T) | null);
  const move = (i: number, d: number) => {
    const j = i + d;
    if (j < 0 || j >= items.length) return;
    const next = [...items];
    [next[i], next[j]] = [next[j], next[i]];
    onItems(next);
  };
  return (
    <div className="space-y-3">
      {items.map((it, i) => (
        <fieldset key={i} className="space-y-2.5 rounded-lg border border-border p-3">
          <div className="flex items-center gap-1 max-sm:flex-wrap">
            <legend className="flex-1 text-[12px] font-medium text-soft max-sm:min-w-24">{itemLabel(i)}</legend>
            <button type="button" className="btn-icon-ghost max-sm:size-11" aria-label={`${itemLabel(i)}を上へ`} disabled={i === 0} onClick={() => move(i, -1)}>
              <ChevronUp />
            </button>
            <button type="button" className="btn-icon-ghost max-sm:size-11" aria-label={`${itemLabel(i)}を下へ`} disabled={i === items.length - 1} onClick={() => move(i, 1)}>
              <ChevronDown />
            </button>
            <button type="button" className="btn-icon-ghost text-danger hover:text-danger max-sm:size-11" aria-label={`${itemLabel(i)}を削除`} onClick={() => onItems(items.filter((_, j) => j !== i))}>
              <TrashIcon />
            </button>
          </div>
          {fields.map((f) => (
            <TextField key={f.key} label={f.label} value={typeof it[f.key] === "string" ? (it[f.key] as string) : ""} multiline={f.multiline} rows={f.rows} maxLength={f.maxLength} placeholder={f.placeholder} hint={f.hint} onChange={(v) => onText(i, f.key, v)} />
          ))}
          {extra?.(it, i)}
        </fieldset>
      ))}
      <button type="button" className="btn-secondary w-full" disabled={items.length >= max} onClick={() => create && onItems([...items, create()])}>
        <PlusIcon className="size-3" />
        {items.length >= max ? `${max} 件までです` : addLabel}
      </button>
    </div>
  );
}

/** ギャラリーの写真(複数をまとめて追加・説明・並べ替え・削除) */
export function GalleryField({
  pageId,
  sectionId,
  images,
  max,
  onCaption,
  onAlt,
  onImages,
}: {
  pageId: number;
  /** 写真の説明の欄の id(fieldDomId)に使う */
  sectionId: string;
  images: { src: string; caption: string; alt: string }[];
  max: number;
  onCaption: (i: number, v: string) => void;
  onAlt: (i: number, v: string) => void;
  onImages: (images: { src: string; caption: string; alt: string }[]) => void;
}) {
  const input = useRef<HTMLInputElement>(null);
  const { busy, error, uploadAll } = useLpImageUpload(pageId);
  const notes = useId();
  const move = (i: number, d: number) => {
    const j = i + d;
    if (j < 0 || j >= images.length) return;
    const next = [...images];
    [next[i], next[j]] = [next[j], next[i]];
    onImages(next);
  };
  return (
    <div className="space-y-3">
      {images.length > 0 && <AiDraftSharedNotes prefix={notes} />}
      {images.length > 0 && (
        <p className="text-[12px] leading-relaxed text-soft" data-gallery-hint>
          「キャプション」は写真の下に出ます。「写真の説明」は、検索や読み上げのために使います。画面には出ません。空のままなら、近くの文字を使います。
        </p>
      )}
      {images.map((im, i) => (
        <div key={`${im.src}-${i}`} className="flex gap-3 rounded-lg border border-border p-2">
          {/* eslint-disable-next-line @next/next/no-img-element -- アップロードした写真の確認 */}
          <img src={im.src} alt="" className="size-20 shrink-0 rounded-md object-cover" />
          <div className="min-w-0 flex-1 space-y-1.5">
            <label className="block">
              <span className="label">キャプション</span>
              <input className="field" aria-label={`写真 ${i + 1} のキャプション`} value={im.caption} maxLength={80} placeholder="キャプション（任意）" onChange={(e) => onCaption(i, e.target.value)} />
            </label>
            <label className="block">
              <span className="label">写真の説明</span>
              <input id={fieldDomId(sectionId, `images.${i}.alt`)} className="field" aria-label={`写真 ${i + 1} の写真の説明`} value={im.alt} placeholder="例: 窓際の席" onChange={(e) => onAlt(i, clipChars(e.target.value, ALT_MAX))} />
            </label>
            <AiDraftButton target={{ kind: "alt", sectionId, altPath: `images.${i}.alt` }} value={im.alt} fieldId={fieldDomId(sectionId, `images.${i}.alt`)} what={`写真 ${i + 1} の写真の説明`} sharedNotes={notes} />
            <div className="flex items-center gap-1">
              <button type="button" className="btn-icon-ghost max-sm:size-11" aria-label={`写真 ${i + 1} を前へ`} disabled={i === 0} onClick={() => move(i, -1)}>
                <ChevronUp />
              </button>
              <button type="button" className="btn-icon-ghost max-sm:size-11" aria-label={`写真 ${i + 1} を後ろへ`} disabled={i === images.length - 1} onClick={() => move(i, 1)}>
                <ChevronDown />
              </button>
              <button type="button" className="btn-icon-ghost ml-auto text-danger hover:text-danger max-sm:size-11" aria-label={`写真 ${i + 1} を外す`} onClick={() => onImages(images.filter((_, j) => j !== i))}>
                <TrashIcon />
              </button>
            </div>
          </div>
        </div>
      ))}
      <button type="button" className="btn-secondary w-full" disabled={busy || images.length >= max} onClick={() => input.current?.click()}>
        <ImageIcon />
        {busy ? "保存中…" : images.length >= max ? `${max} 枚までです` : "写真を追加（複数選べます）"}
      </button>
      <input
        ref={input}
        type="file"
        multiple
        accept={IMAGE_ACCEPT}
        className="hidden"
        aria-label="ギャラリーに写真を追加"
        onChange={(e) => {
          const files = Array.from(e.target.files ?? []).slice(0, Math.max(0, max - images.length));
          // 保存できた順に足していく(途中で失敗しても、それまでの写真は残す)
          let acc = images;
          if (files.length)
            void uploadAll(files, (url) => {
              acc = [...acc, { src: url, caption: "", alt: "" }];
              onImages(acc);
            }).finally(() => {
              if (input.current) input.current.value = "";
            });
        }}
      />
      {error && <p className="text-[12px] leading-relaxed text-danger">{error}</p>}
    </div>
  );
}

/**
 * ギャラリーに Instagram の投稿を取り込む(Instagram・Google 連携)。
 * 取り込んだ写真は /site-assets/ig/… のまま使う(Instagram を切断しても消えない)
 */
export function InstagramPicker({
  posts,
  current,
  room,
  onAdd,
}: {
  posts: { id: string; src: string; alt: string }[];
  current: string[];
  room: number;
  onAdd: (items: { src: string; caption: string; alt: string }[]) => void;
}) {
  const [open, setOpen] = useState(false);
  const [picked, setPicked] = useState<string[]>([]);
  const choices = posts.filter((p) => !current.includes(p.src));
  if (!posts.length) return null;
  const toggle = (src: string) => setPicked((x) => (x.includes(src) ? x.filter((s) => s !== src) : x.length < room ? [...x, src] : x));
  if (!open)
    return (
      <button type="button" className="btn-secondary w-full" onClick={() => setOpen(true)} disabled={room <= 0}>
        Instagram の投稿から選ぶ
      </button>
    );
  return (
    <div className="space-y-2 rounded-lg border border-border p-3">
      <p className="text-[12px] text-soft">取り込む投稿を選んでください（あと {room} 枚まで）</p>
      {choices.length === 0 ? (
        <p className="text-[12px] text-subtle">取り込める投稿はすべて追加済みです。</p>
      ) : (
        <div className="grid grid-cols-4 gap-1.5">
          {choices.map((p) => {
            const on = picked.includes(p.src);
            return (
              <button
                key={p.id}
                type="button"
                aria-pressed={on}
                aria-label={p.alt || "Instagram の投稿"}
                onClick={() => toggle(p.src)}
                className={`relative aspect-square overflow-hidden rounded-md border-2 ${on ? "border-primary" : "border-transparent"}`}
              >
                {/* eslint-disable-next-line @next/next/no-img-element -- 取り込んだ Instagram の写真 */}
                <img src={p.src} alt="" className="size-full object-cover" />
                {on && <span className="absolute top-1 right-1 size-3 rounded-full bg-primary ring-2 ring-white" />}
              </button>
            );
          })}
        </div>
      )}
      <div className="flex gap-2">
        <button
          type="button"
          className="btn-primary flex-1"
          disabled={!picked.length}
          onClick={() => {
            onAdd(picked.map((src) => ({ src, caption: "", alt: "" })));
            setPicked([]);
            setOpen(false);
          }}
        >
          {picked.length ? `${picked.length} 枚を追加` : "追加"}
        </button>
        <button type="button" className="btn-secondary" onClick={() => (setPicked([]), setOpen(false))}>
          閉じる
        </button>
      </div>
    </div>
  );
}
