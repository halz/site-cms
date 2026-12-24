"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { audit } from "@/lib/data/audit";
import { invalidateLpInAction } from "@/lp/public";
import { listStaff } from "@/lib/data/staff";
import { isPlaceId, normalizeInstagramHandle, SOCIAL_APP_FIELDS, SOCIAL_APP_KEYS, socialAppError } from "@/lib/domain/social";
import { requireGod } from "@/lib/auth";
import { requireSocialManage } from "@/lib/social/access";
import { placesApiKey } from "@/lib/social/config";
import { getPlacesEnabled, PLACES_LIMIT_MAX, savePlacesEnabled, savePlacesLimit } from "@/lib/social/places-reviews";
import { chooseGoogleLocation, syncGoogleReviews } from "@/lib/social/google";
import { applyGoogleBookingLink, applyGoogleHours } from "@/lib/social/google-sync";
import { fetchJson, SocialApiError } from "@/lib/social/http";
import { chooseInstagramAccount, syncInstagram } from "@/lib/social/instagram";
import { deleteConnection, getConnection, getSocialApps, getSocialSettings, saveSocialApps, saveSocialSettings, type SocialProvider } from "@/lib/social/store";

export type SocialFormState = { error?: string; ok?: string } | null;

const message = (e: unknown, fallback: string) => (e instanceof SocialApiError || e instanceof Error ? e.message : fallback);

function done(ok: string, lp = false): SocialFormState {
  revalidatePath("/admin/settings/instagram");
  revalidatePath("/admin/settings/google");
  if (lp) invalidateLpInAction(); // 公開 LP に出る内容(地図・Instagram)が変わる
  return { ok };
}

// ---- Google マップ(地図に出すお店) ----

export async function saveMapSettings(_: SocialFormState, fd: FormData): Promise<SocialFormState> {
  try {
    await requireSocialManage();
    const s = await getSocialSettings();
    const placeId = String(fd.get("placeId") ?? "").trim();
    if (placeId && !isPlaceId(placeId)) return { error: "Place ID の形になっていません（英数字と - _ の 10 文字以上）" };
    const next = { ...s, placeId: placeId || null };
    await saveSocialSettings(next);
    await audit("social.settings", { targetType: "system", details: { placeId: next.placeId } });
    return done("保存しました", true);
  } catch (e) {
    return { error: message(e, "保存できませんでした") };
  }
}

export type PlaceCandidate = { id: string; name: string; address: string };

/** Google マップでお店を探す(Places API の Text Search。結果は保存しない。選んだ Place ID だけを保存する) */
export async function searchPlaces(query: string): Promise<{ places?: PlaceCandidate[]; error?: string }> {
  try {
    await requireSocialManage();
    const key = await placesApiKey();
    if (!key) return { error: "お店の検索は提供側の設定（GOOGLE_PLACES_API_KEY）がまだのため使えません。Place ID を直接入れてください" };
    const q = query.trim().slice(0, 200);
    if (!q) return { error: "店名と住所を入れてください" };
    const r = await fetchJson<{ places?: { id?: string; displayName?: { text?: string }; formattedAddress?: string }[] }>(
      "https://places.googleapis.com/v1/places:searchText",
      {
        method: "POST",
        headers: { "content-type": "application/json", "x-goog-api-key": key, "x-goog-fieldmask": "places.id,places.displayName,places.formattedAddress" },
        body: JSON.stringify({ textQuery: q, languageCode: "ja", regionCode: "JP", pageSize: 5 }),
      },
      (status) => (status === 403 ? "お店の検索が許可されていません（提供側の API キーの設定）" : `Google がエラーを返しました（${status}）`),
    );
    const places = (r.places ?? [])
      .filter((p) => isPlaceId(p.id))
      .slice(0, 5)
      .map((p) => ({ id: p.id!, name: p.displayName?.text ?? "", address: p.formattedAddress ?? "" }));
    return places.length ? { places } : { error: "見つかりませんでした。店名と住所を変えてお試しください" };
  } catch (e) {
    return { error: message(e, "検索できませんでした") };
  }
}

export async function choosePlace(placeId: string): Promise<SocialFormState> {
  const fd = new FormData();
  fd.set("placeId", placeId);
  return saveMapSettings(null, fd);
}

// ---- 提供側の設定(Godmode だけ) ----

/**
 * アプリの ID・シークレット・API キーを保存する(送られてきた項目だけ)。
 * 空欄は「変えない」、clear_<項目> にチェックで画面の値を消す(環境変数があればそちらに戻る)。監査ログには項目名だけを残す
 */
export async function saveAppSettings(_: SocialFormState, fd: FormData): Promise<SocialFormState> {
  try {
    await requireGod();
    const cur = await getSocialApps();
    const next = { ...cur };
    const changed: string[] = [];
    for (const k of SOCIAL_APP_KEYS) {
      if (!fd.has(k)) continue;
      if (fd.get(`clear_${k}`) === "on") {
        if (cur[k] !== null) changed.push(SOCIAL_APP_FIELDS[k].label);
        next[k] = null;
        continue;
      }
      const v = String(fd.get(k) ?? "").trim();
      if (!v || v === cur[k]) continue;
      const err = socialAppError(k, v);
      if (err) return { error: err };
      next[k] = v;
      changed.push(SOCIAL_APP_FIELDS[k].label);
    }
    if (!changed.length) return { ok: "変更はありません" };
    await saveSocialApps(next);
    await audit("social.app_settings", { targetType: "system", details: { changed } });
    return done("保存しました", true);
  } catch (e) {
    return { error: message(e, "保存できませんでした") };
  }
}

/** Google マップの口コミ(Places API)のオン・オフ。オンには、お店のサイトの利用規約の確認が必要(Google Maps Platform 利用規約 3.2.2(a)) */
export async function savePlacesReviewsEnabled(_: SocialFormState, fd: FormData): Promise<SocialFormState> {
  try {
    await requireGod();
    const on = fd.get("on") === "1";
    if (on && fd.get("terms") !== "on") return { error: "オンにするには、利用規約の記載を確かめたチェックが必要です" };
    if (on === (await getPlacesEnabled())) return { ok: "変更はありません" };
    await savePlacesEnabled(on);
    await audit("social.app_settings", { targetType: "system", details: { changed: ["Google マップの口コミ（申請なしの方式）"] } });
    return done("保存しました", true);
  } catch (e) {
    return { error: message(e, "保存できませんでした") };
  }
}

/** Google マップの口コミ(Places API)の月の上限。0 = 使わない */
export async function savePlacesReviewsLimit(_: SocialFormState, fd: FormData): Promise<SocialFormState> {
  try {
    await requireGod();
    const raw = String(fd.get("limit") ?? "").trim();
    const limit = Number(raw);
    if (!/^\d+$/.test(raw) || limit > PLACES_LIMIT_MAX) return { error: `月の上限は 0〜${PLACES_LIMIT_MAX.toLocaleString()} の整数で入れてください` };
    await savePlacesLimit(limit);
    await audit("social.app_settings", { targetType: "system", details: { placesReviewsLimit: limit } });
    return done("保存しました", true);
  } catch (e) {
    return { error: message(e, "保存できませんでした") };
  }
}

// ---- お店の Instagram(リンクだけ。接続しなくても使える) ----

export async function saveInstagramHandle(_: SocialFormState, fd: FormData): Promise<SocialFormState> {
  try {
    await requireSocialManage();
    const raw = String(fd.get("instagramHandle") ?? "").trim();
    const handle = raw ? normalizeInstagramHandle(raw) : null;
    if (raw && !handle) return { error: "Instagram のアカウント名が正しくありません（英数字・ . ・ _ の 30 文字まで）" };
    const s = await getSocialSettings();
    await saveSocialSettings({ ...s, instagramHandle: handle });
    await audit("social.settings", { targetType: "system", details: { instagramHandle: handle } });
    return done("保存しました", true);
  } catch (e) {
    return { error: message(e, "保存できませんでした") };
  }
}

// ---- スタッフの Instagram ----

export async function saveStaffInstagram(_: SocialFormState, fd: FormData): Promise<SocialFormState> {
  try {
    await requireSocialManage();
    const s = await getSocialSettings();
    const staff = await listStaff();
    const map: Record<string, string> = {};
    for (const st of staff) {
      const raw = String(fd.get(`ig_${st.id}`) ?? "").trim();
      if (!raw) continue;
      const h = normalizeInstagramHandle(raw);
      if (!h) return { error: `${st.name}さんの Instagram のアカウント名が正しくありません（英数字・ . ・ _ の 30 文字まで）` };
      map[String(st.id)] = h;
    }
    await saveSocialSettings({ ...s, staffInstagram: map });
    await audit("social.settings", { targetType: "system", details: { staffInstagram: map } });
    return done("保存しました", true);
  } catch (e) {
    return { error: message(e, "保存できませんでした") };
  }
}

// ---- 接続 ----

export async function syncNow(provider: SocialProvider): Promise<SocialFormState> {
  try {
    await requireSocialManage();
    const r = provider === "instagram" ? await syncInstagram({ force: true }) : await syncGoogleReviews({ force: true });
    if (!r.ok) return { error: r.error };
    await audit("social.sync", { targetType: "system", details: { provider, ...("added" in r ? { added: r.added } : {}), ...("count" in r && r.count != null ? { count: r.count } : {}) } });
    return done("取り込みました", provider === "instagram");
  } catch (e) {
    return { error: message(e, "取り込めませんでした") };
  }
}

/** 接続を解除する。画面の表示が「接続する前」に変わるので、結果は画面の上に出す(redirect) */
export async function disconnect(provider: SocialProvider): Promise<SocialFormState> {
  try {
    await requireSocialManage();
    const conn = await getConnection(provider);
    if (!conn) return { ok: "接続されていません" };
    await deleteConnection(provider);
    await audit("social.disconnect", { targetType: "system", details: { provider, account: conn.accountName } });
    done("接続を解除しました", true);
  } catch (e) {
    return { error: message(e, "解除できませんでした") };
  }
  redirect(`/admin/settings/${provider}?disconnected=1`);
}

export async function chooseLocation(_: SocialFormState, fd: FormData): Promise<SocialFormState> {
  try {
    await requireSocialManage();
    const c = await chooseGoogleLocation(String(fd.get("location") ?? ""));
    await audit("social.location", { targetType: "system", details: { location: c.title, account: c.accountName } });
    await syncGoogleReviews({ force: true });
    return done(`「${c.title}」を選びました`, true);
  } catch (e) {
    return { error: message(e, "選べませんでした") };
  }
}

/** 共有された Instagram アカウントのうち、使うアカウントを選ぶ */
export async function chooseIgAccount(_: SocialFormState, fd: FormData): Promise<SocialFormState> {
  try {
    await requireSocialManage();
    const a = await chooseInstagramAccount(String(fd.get("account") ?? ""));
    await audit("social.location", { targetType: "system", details: { provider: "instagram", account: a.username } });
    await syncInstagram({ force: true });
    return done(`@${a.username} を使います`, true);
  } catch (e) {
    return { error: message(e, "選べませんでした") };
  }
}

// ---- Google への反映 ----

export async function pushHoursToGoogle(): Promise<SocialFormState> {
  try {
    await requireSocialManage();
    const r = await applyGoogleHours();
    if (!r.changed) return done("Google の営業時間はすでに同じです");
    await audit("social.google_hours", { targetType: "system", details: { regularChanged: r.regularChanged, specialAdd: r.specialAdd, specialRemove: r.specialRemove } });
    return done("Google に反映しました（Google での反映には少し時間がかかることがあります）");
  } catch (e) {
    return { error: message(e, "Google に反映できませんでした") };
  }
}

export async function setAutoSync(on: boolean): Promise<SocialFormState> {
  try {
    await requireSocialManage();
    const s = await getSocialSettings();
    await saveSocialSettings({ ...s, gbpAutoSync: on });
    await audit("social.settings", { targetType: "system", details: { gbpAutoSync: on } });
    return done(on ? "毎朝 Google に反映します" : "毎朝の反映を止めました");
  } catch (e) {
    return { error: message(e, "保存できませんでした") };
  }
}

export async function pushBookingLink(): Promise<SocialFormState> {
  try {
    await requireSocialManage();
    const r = await applyGoogleBookingLink();
    if (r.result !== "unchanged") await audit("social.google_booking", { targetType: "system", details: { uri: r.uri, result: r.result } });
    return done(r.result === "unchanged" ? "すでにこの予約ページが設定されています" : "Google の「予約」ボタンに予約ページを設定しました");
  } catch (e) {
    return { error: message(e, "設定できませんでした") };
  }
}
