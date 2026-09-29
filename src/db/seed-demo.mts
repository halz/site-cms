// 動作確認用のデモデータ(ローカル専用)。本番DBでは実行しないでください。
import { db } from "./client";
import { customers, kartes, menus, promotionItems, promotions, reservationMenus, reservations, saleItems, sales } from "./schema";
import { addDays, jstDate } from "../lib/domain/time";

if (process.env.TURSO_DATABASE_URL?.startsWith("libsql://")) {
  console.error("本番(Turso)DBにはデモデータを入れません");
  process.exit(1);
}

const today = jstDate();
const allMenus = await db.select().from(menus);
const menu = (name: string) => {
  const m = allMenus.find((x) => x.name === name);
  if (!m) throw new Error(`先に npm run db:seed を実行してください (${name})`);
  return m;
};

const people = [
  { name: "佐藤 美咲", kana: "さとう みさき", phone: "090-1234-5678", birthday: `1992-${today.slice(5, 7)}-14`, notes: "頭皮が敏感。ジアミン少なめ" },
  { name: "鈴木 あかり", kana: "すずき あかり", phone: "080-2345-6789", email: "akari@example.com" },
  { name: "高橋 陽菜", kana: "たかはし ひな", phone: "070-3456-7890", notes: "会話少なめが好み" },
  { name: "田中 結衣", kana: "たなか ゆい", phone: "090-4567-8901" },
  { name: "伊藤 さくら", kana: "いとう さくら", phone: "080-5678-9012" },
];
const ids: number[] = [];
for (const p of people) {
  const [c] = await db.insert(customers).values(p).returning({ id: customers.id });
  ids.push(c.id);
}

async function book(customerId: number, date: string, start: string, names: string[], status: "booked" | "in_service" | "done" | "cancelled" = "booked", karte?: { treatment?: string; recipe?: string; memo?: string }) {
  const ms = names.map(menu);
  const [h, m] = start.split(":").map(Number);
  const startMin = h * 60 + m;
  const endMin = startMin + ms.reduce((a, x) => a + x.durationMin, 0);
  const [r] = await db.insert(reservations).values({ customerId, date, startMin, endMin, status }).returning({ id: reservations.id });
  await db.insert(reservationMenus).values(ms.map((x) => ({ reservationId: r.id, menuId: x.id, name: x.name, category: x.category, price: x.price, durationMin: x.durationMin })));
  if (status === "done") {
    const total = ms.reduce((a, x) => a + x.price, 0);
    const [s] = await db.insert(sales).values({ reservationId: r.id, customerId, date, paymentMethod: "card", total }).returning({ id: sales.id });
    await db.insert(saleItems).values(ms.map((x) => ({ saleId: s.id, kind: "service" as const, name: x.name, amount: x.price, menuId: x.id })));
  }
  if (karte) await db.insert(kartes).values({ reservationId: r.id, customerId, ...karte });
}

// プロモーション(セット価格・mix & match)
const [promo] = await db.insert(promotions).values({ name: "カット＋カラー セット", setPrice: 10500, note: "オープン記念" }).returning({ id: promotions.id });
await db.insert(promotionItems).values([
  { promotionId: promo.id, slot: 0, menuId: menu("カット").id },
  { promotionId: promo.id, slot: 1, menuId: menu("カラー").id },
  { promotionId: promo.id, slot: 1, menuId: menu("リタッチカラー").id },
]);
const [promo2] = await db.insert(promotions).values({ name: "癒しセット（カット＋トリートメント＋スパ）", setPrice: 11000 }).returning({ id: promotions.id });
await db.insert(promotionItems).values([
  { promotionId: promo2.id, slot: 0, menuId: menu("カット").id },
  { promotionId: promo2.id, slot: 1, menuId: menu("トリートメント").id },
  { promotionId: promo2.id, slot: 2, menuId: menu("ヘッドスパ").id },
]);

// 過去の来店(再来店フォロー・前回カルテの確認用)
await book(ids[0], addDays(today, -50), "11:00", ["カット", "カラー"], "done", { treatment: "全体-3cm、顔まわりレイヤー", recipe: "8Lv アッシュベージュ 6%:3% 1:1 放置20分", memo: "次回はハイライト検討" });
await book(ids[2], addDays(today, -48), "14:00", ["カット"], "done", { treatment: "ボブ 前下がり" });
await book(ids[3], addDays(today, -1), "15:00", ["カット", "トリートメント"], "done");

// 今日
await book(ids[1], today, "10:00", ["カット"], "done");
await book(ids[0], today, "11:30", ["カット", "カラー"], "in_service");
await book(ids[3], today, "12:30", ["前髪カット"]); // 佐藤様のカラー放置中に並行
await book(ids[4], today, "15:00", ["パーマ"]);
await book(ids[2], today, "17:30", ["前髪カット"], "cancelled");

// 明日(前日リマインド用)
await book(ids[3], addDays(today, 1), "13:00", ["リタッチカラー"]);
await book(ids[4], addDays(today, 1), "16:00", ["ヘッドスパ"]);

console.log("demo data inserted");
