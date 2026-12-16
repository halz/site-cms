"use server";

import { revalidatePath } from "next/cache";
import { requireGod } from "@/lib/auth";
import { audit } from "@/lib/data/audit";
import { allowLocalTargets, fetchSiteData } from "@/lib/mycrm/client";
import { countsText, FAIL_MESSAGES, inheritedText } from "@/lib/mycrm/format";
import { invalidateEmbedState } from "@/lib/mycrm/embed";
import { deleteAll, type EmbedGrant, getConn, getKey, SAVE_FAILED_MESSAGE, saveSettings, setEmbedFlag, setEmbedGrant } from "@/lib/mycrm/store";
import { importMycrm, type ImportOutcome, resendStatus } from "@/lib/mycrm/sync";
import { checkMycrmUrl } from "@/lib/mycrm/url";
import { invalidateLpInAction, rememberAdminOrigin } from "@/lp/public";

export type MycrmFormState = { error?: string; ok?: string; detail?: string; link?: { href: string; label: string } } | null;

/** キーの形(mycrm_ + 英数字・-・_)。合わないときの文面に、入れられたキーは出さない */
const KEY_RE = /^mycrm_[A-Za-z0-9_-]{8,200}$/;

function afterChange() {
  revalidatePath("/admin/settings/mycrm");
  revalidatePath("/admin/settings");
  invalidateLpInAction(); // 公開ページ・編集画面の「使えるデータ」が変わる
}

/**
 * いま開いている管理画面の URL を覚える(MyCRM へ送る状態の adminUrl になる)。公開ページが 0 件のお店は、公開のときに覚える機会が無いので、
 * ここ(「MyCRM の中に表示する」をオンにしたとき・取り込むとき)でも覚える。LP の独自ドメインから開いたときは覚えない(rememberAdminOrigin の既存の決まり)。
 * 覚えるのに失敗しても、もとの操作は失敗させない(中身・エラーは外へ出さない)
 */
async function rememberAdmin(): Promise<void> {
  try {
    await rememberAdminOrigin();
  } catch {
    // 覚えられなかっただけ。もとの操作は続ける
  }
}

/** 取り込みの結果を、画面に出す文にする(失敗の文面は、種類ごとに決まっている。キー・URL は含めない) */
function outcomeState(o: ImportOutcome): MycrmFormState {
  switch (o.status) {
    case "ok":
      return { ok: "MyCRM から取り込みました", detail: countsText(o.snapshot) };
    case "failed":
      return { error: FAIL_MESSAGES[o.kind] };
    case "busy":
      return { error: "取り込み中です。少し待ってから、もう一度押してください" };
    case "discarded":
      return { error: "取り込みの途中で設定が変わったため、結果は使いませんでした。もう一度試してください" };
    case "no_key":
      return { error: "キーが保存されていません。キーを入れて保存してください" };
    case "off":
      return { error: "「MyCRM 連携を使う」がオフです。オンにして保存してください" };
    case "skipped":
      return { ok: "最近取り込み済みです" };
  }
}

/** 設定の保存(スイッチ・URL・キー)。キーが空のときは、いまのキーを使い続ける */
export async function saveMycrm(_: MycrmFormState, fd: FormData): Promise<MycrmFormState> {
  await requireGod();
  const enabled = fd.get("enabled") === "on";
  const urlRaw = String(fd.get("url") ?? "");
  const keyRaw = String(fd.get("key") ?? "").trim();
  const before = await getConn();
  const url = checkMycrmUrl(urlRaw, { allowLocal: allowLocalTargets() });
  if (!url.ok) return { error: url.error };
  if (keyRaw && !KEY_RE.test(keyRaw)) return { error: "キーの形が正しくありません。MyCRM の「連携の設定」に出た mycrm_ で始まるキーを、そのまま入れてください" };
  const savedKey = await getKey();
  const keyChanged = Boolean(keyRaw) && keyRaw !== savedKey;
  if (enabled && !keyRaw && !savedKey) return { error: "キーを入れてください(MyCRM の「連携の設定」で発行します)" };

  const changed: string[] = [];
  if (!before) changed.push("connected");
  if ((before?.enabled ?? false) !== enabled) changed.push("switch");
  if (before && before.url !== url.origin) changed.push("url");
  if (keyChanged) changed.push("key");
  if (changed.length === 0) return { ok: "変更はありません" };

  // 設定は、全部入るか全部入らないか(1 回の batch)。宛先が変わったら、前の宛先から取り込んだ内容は使わない(捨てる)。
  // 失敗しても、キーを含みうる DB のエラーは外へ出さない(決まった文だけ返す。ログにも出さない)。失敗したら設定は前のまま
  try {
    await saveSettings({ enabled, url: url.origin, key: keyChanged ? keyRaw : undefined, embed: !before && fd.get("embed") === "on", embedEdit: !before && fd.get("embedEdit") === "on", embedPublish: !before && fd.get("embedPublish") === "on" });
  } catch {
    return { error: SAVE_FAILED_MESSAGE }; // 例外(もとの文・cause)は、使わない・出さない
  }
  // 監査ログには事実だけ(URL・キーの値は書かない)
  invalidateEmbedState(); // スイッチ・宛先が変わったので、「どこの画面の中に出してよいか」も読み直す
  await audit("settings.mycrm", { actor: "owner", targetType: "settings", details: { changed, enabled } });
  afterChange();
  if (!enabled) return { ok: "保存しました(連携はオフです。公開ページは今までどおりです)" };
  await rememberAdmin(); // この取り込みで MyCRM へ送る状態に、いまの管理画面の URL を載せる
  const o = await importMycrm({ force: true });
  afterChange();
  const r = outcomeState(o);
  if (r?.error) return { ok: "保存しました", error: `取り込みはできませんでした。${r.error}` };
  // つないだ直後の取り込み: 店舗情報・メニューなどを引き継いだことを知らせ、取り込んだ内容を見られる画面へ案内する
  return { ok: "保存して、取り込みました", detail: o.status === "ok" ? inheritedText(o.snapshot) : r?.detail, link: { href: "/admin/settings/mycrm-info", label: "取り込んだ内容を見る" } };
}

/** 接続テスト。フォームの URL・キー(キーが空なら保存済みのキー)で、MyCRM に 1 回だけ問い合わせる。保存済みの設定のままなら、結果を保存する */
export async function testMycrm(_: MycrmFormState, fd: FormData): Promise<MycrmFormState> {
  await requireGod();
  const urlRaw = String(fd.get("url") ?? "");
  const keyRaw = String(fd.get("key") ?? "").trim();
  const url = checkMycrmUrl(urlRaw, { allowLocal: allowLocalTargets() });
  if (!url.ok) return { error: url.error };
  if (keyRaw && !KEY_RE.test(keyRaw)) return { error: "キーの形が正しくありません。MyCRM の「連携の設定」に出た mycrm_ で始まるキーを、そのまま入れてください" };
  const conn = await getConn();
  if (!keyRaw && conn?.enabled && conn.url === url.origin) {
    // 保存済みの設定のまま(連携オン): 取り込みとして実行する(結果は保存される)
    await rememberAdmin();
    const o = await importMycrm({ force: true });
    afterChange();
    return outcomeState(o);
  }
  const key = keyRaw || (await getKey());
  if (!key) return { error: "キーを入れてください(MyCRM の「連携の設定」で発行します)" };
  const res = await fetchSiteData({ url: url.origin, key });
  if (!res.ok) return { error: FAIL_MESSAGES[res.kind] };
  return { ok: "つながりました(まだ保存していません)", detail: countsText(res.snapshot) };
}

/** 今すぐ取り込む */
export async function importNow(): Promise<MycrmFormState> {
  await requireGod();
  await rememberAdmin(); // 公開ページが 0 件でも、この取り込みで送る状態に、いまの管理画面の URL が載る
  const o = await importMycrm({ force: true });
  afterChange();
  return outcomeState(o);
}

/**
 * 「MyCRM の中に表示する」のオン・オフ。つないであるとき(連携オン・キーあり)だけ変えられる。
 * 保存できたら、MyCRM へ状態を送り直す(MyCRM の画面が、すぐ切り替わる)。送れなくても、保存は残る(あとで取り込みのたびに送る)
 */
export async function setMycrmEmbed(on: boolean): Promise<MycrmFormState> {
  await requireGod();
  const conn = await getConn();
  if (!conn?.enabled || !(await getKey())) return { error: "先に「MyCRM 連携を使う」をオンにして、キーを保存してください" };
  if (conn.embed === on) return { ok: "変更はありません" };
  if (!(await setEmbedFlag(on))) return { error: SAVE_FAILED_MESSAGE };
  invalidateEmbedState();
  await audit("settings.mycrm_embed", { actor: "owner", targetType: "settings", details: { embed: on } });
  if (on) await rememberAdmin(); // 公開ページが 0 件でも開けるように。同じ呼び出しで送る状態に載せる
  const sent = await resendStatus();
  afterChange();
  const base = on ? "「MyCRM の中に表示する」をオンにしました" : "「MyCRM の中に表示する」をオフにしました";
  return sent ? { ok: base } : { ok: `${base}(MyCRM への連絡は、まだ届いていません。「今すぐ取り込む」を押すと、もう一度送ります)` };
}

/**
 * 枠の中(MyCRM の画面の中)から入った人への許可: 「ページを作る・直す(下書きまで)」(edit)と「ページを公開する」(publish)。Godmode だけが変えられる。
 * 共通パスワードで入ったスタッフの権限は変えない(判定は src/lp/host/server.ts。呼ぶたびにいまの設定を読むので、変えるとすぐ効く)
 */
export async function setMycrmEmbedGrant(kind: EmbedGrant, on: boolean): Promise<MycrmFormState> {
  await requireGod();
  if (kind !== "edit" && kind !== "publish") return { error: "変更できませんでした" };
  const conn = await getConn();
  if (!conn?.enabled || !(await getKey())) return { error: "先に「MyCRM 連携を使う」をオンにして、キーを保存してください" };
  if ((kind === "edit" ? conn.embedEdit : conn.embedPublish) === on) return { ok: "変更はありません" };
  if (!(await setEmbedGrant(kind, on))) return { error: SAVE_FAILED_MESSAGE };
  await audit("settings.mycrm_embed_grant", { actor: "owner", targetType: "settings", details: { kind, on } });
  afterChange();
  return { ok: on ? "オンにしました" : "オフにしました" };
}

/** 接続を解除する(キーと、取り込んだ内容を消す) */
export async function disconnectMycrm(): Promise<MycrmFormState> {
  await requireGod();
  await deleteAll();
  invalidateEmbedState();
  await audit("settings.mycrm_disconnect", { actor: "owner", targetType: "settings", details: { disconnected: true } });
  afterChange();
  return { ok: "接続を解除しました(キーと、取り込んだ内容を消しました)" };
}
