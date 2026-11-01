// 動作確認用のデモデータ(ローカル専用)。本番DBでは実行しないでください。
import { db } from "./client";
import {
  customers,
  inventoryItems,
  itemCategories,
  kartes,
  menuMaterials,
  menus,
  promotionItems,
  promotions,
  purchaseLines,
  purchaseSlips,
  reservationMenus,
  reservations,
  saleItems,
  sales,
  stockMovements,
  suppliers,
} from "./schema";
import { stepsOf } from "../lib/domain/steps";
import { addDays, jstDate } from "../lib/domain/time";

// Turso に入れてよいのは、プレビュー専用 DB(Vercel の Preview 環境で PREVIEW_DB=1)の時だけ
const previewDb = process.env.VERCEL_ENV === "preview" && process.env.PREVIEW_DB === "1";
if (process.env.TURSO_DATABASE_URL?.startsWith("libsql://") && !previewDb) {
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
  await db.insert(reservationMenus).values(
    ms.map((x) => ({ reservationId: r.id, menuId: x.id, name: x.name, category: x.category, price: x.price, durationMin: x.durationMin, processStartMin: x.processStartMin, processMin: x.processMin, steps: stepsOf(x) })),
  );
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

// ---- 在庫 ----
const [dealer, net] = await db
  .insert(suppliers)
  .values([
    { name: "ABC美容商事", contactName: "山田", phone: "03-1234-0000", email: "order@abc-biyou.example", terms: "月末締め翌月末払い・火金配送" },
    { name: "ビューティ通販", website: "https://shop.example.com", terms: "5,000円以上送料無料" },
  ])
  .returning({ id: suppliers.id });
const cats = await db
  .insert(itemCategories)
  .values(["カラー剤", "パーマ剤", "トリートメント", "シャンプー", "ペーパー・消耗品"].map((name, i) => ({ name, sortOrder: i })))
  .returning({ id: itemCategories.id, name: itemCategories.name });
const cat = (n: string) => cats.find((c) => c.name === n)!.id;
const stockItems = await db
  .insert(inventoryItems)
  .values([
    { name: "アディクシー 8 サファイア", kind: "material", categoryId: cat("カラー剤"), supplierId: dealer.id, barcode: "4901234500013", unit: "本", contentAmount: 80, contentUnit: "g", cost: 1100, reorderPoint: 2, stock: 4 },
    { name: "アディクシー 10 グレーパール", kind: "material", categoryId: cat("カラー剤"), supplierId: dealer.id, barcode: "4901234500020", unit: "本", contentAmount: 80, contentUnit: "g", cost: 1100, reorderPoint: 2, stock: 1 },
    { name: "オキシ 6% 1000ml", kind: "material", categoryId: cat("カラー剤"), supplierId: dealer.id, barcode: "4901234500037", unit: "本", contentAmount: 1000, contentUnit: "ml", cost: 900, reorderPoint: 1, stock: 2 },
    { name: "コスメパーマ 1剤", kind: "material", categoryId: cat("パーマ剤"), supplierId: dealer.id, unit: "本", contentAmount: 400, contentUnit: "ml", cost: 2400, reorderPoint: 1, stock: 1 },
    { name: "システムトリートメント 4step", kind: "material", categoryId: cat("トリートメント"), supplierId: dealer.id, unit: "セット", contentAmount: 30, contentUnit: "回", cost: 9000, reorderPoint: 0, stock: 1 },
    { name: "ホームケアシャンプー 250ml", kind: "retail", categoryId: cat("シャンプー"), supplierId: net.id, barcode: "4901234500044", unit: "本", cost: 1650, price: 3300, reorderPoint: 3, stock: 5 },
    { name: "カラーペーパー", kind: "supply", categoryId: cat("ペーパー・消耗品"), supplierId: net.id, unit: "箱", contentAmount: 500, contentUnit: "枚", cost: 1200, reorderPoint: 1, stock: 1 },
    { name: "ニトリルグローブ M", kind: "supply", categoryId: cat("ペーパー・消耗品"), supplierId: net.id, barcode: "4901234500051", unit: "箱", contentAmount: 100, contentUnit: "枚", cost: 800, reorderPoint: 1, stock: 3 },
  ])
  .returning();
const it = (n: string) => stockItems.find((i) => i.name.startsWith(n))!;
const [slip] = await db
  .insert(purchaseSlips)
  .values({ supplierId: dealer.id, purchaseDate: addDays(today, -7), slipNo: "D-20418", total: 3100 })
  .returning({ id: purchaseSlips.id });
await db.insert(purchaseLines).values([
  { slipId: slip.id, itemId: it("アディクシー 8").id, name: "ADX 8 サファイア 80g", quantity: 2, unitCost: 1100, amount: 2200 },
  { slipId: slip.id, itemId: it("オキシ").id, name: "オキシ6% 1L", quantity: 1, unitCost: 900, amount: 900 },
]);
// 履歴の合計が現在庫と一致するように: 初期在庫 + 仕入
const purchased = new Map([[it("アディクシー 8").id, 2], [it("オキシ").id, 1]]);
await db.insert(stockMovements).values([
  ...stockItems.map((i) => ({ itemId: i.id, date: addDays(today, -30), kind: "adjust" as const, quantity: i.stock - (purchased.get(i.id) ?? 0), note: "初期在庫" })),
  ...[...purchased].map(([itemId, quantity]) => ({ itemId, date: addDays(today, -7), kind: "purchase" as const, quantity, refId: slip.id })),
]);
await db.insert(menuMaterials).values([
  { menuId: menu("カラー").id, itemId: it("アディクシー 8").id, amount: 60 },
  { menuId: menu("カラー").id, itemId: it("オキシ").id, amount: 60 },
  { menuId: menu("カラー").id, itemId: it("カラーペーパー").id, amount: 15 },
  { menuId: menu("カラー").id, itemId: it("ニトリル").id, amount: 2 },
  { menuId: menu("リタッチカラー").id, itemId: it("アディクシー 8").id, amount: 40 },
  { menuId: menu("リタッチカラー").id, itemId: it("オキシ").id, amount: 40 },
  { menuId: menu("リタッチカラー").id, itemId: it("ニトリル").id, amount: 2 },
]);

console.log("demo data inserted");
