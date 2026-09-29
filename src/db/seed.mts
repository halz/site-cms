import { db } from "./client";
import { menus } from "./schema";

// 初期メニュー(設定画面から自由に編集できます)
const initialMenus = [
  { name: "カット", category: "cut", price: 5500, durationMin: 60, cycleDays: 45 },
  { name: "前髪カット", category: "cut", price: 1100, durationMin: 15, cycleDays: 21 },
  { name: "カラー", category: "color", price: 7700, durationMin: 90, cycleDays: 40 },
  { name: "リタッチカラー", category: "color", price: 5500, durationMin: 60, cycleDays: 35 },
  { name: "パーマ", category: "perm", price: 8800, durationMin: 120, cycleDays: 75 },
  { name: "トリートメント", category: "treatment", price: 3300, durationMin: 30, cycleDays: null },
  { name: "ヘッドスパ", category: "treatment", price: 4400, durationMin: 30, cycleDays: null },
];

const existing = await db.select().from(menus);
if (existing.length === 0) {
  await db.insert(menus).values(initialMenus.map((m, i) => ({ ...m, sortOrder: i })));
  console.log(`seeded ${initialMenus.length} menus`);
} else {
  console.log("menus already exist; skipped");
}
