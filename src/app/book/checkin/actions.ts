"use server";

import { eq } from "drizzle-orm";
import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { db } from "@/db/client";
import { customers } from "@/db/schema";
import { performCheckIn } from "@/lib/data/checkins";
import { getMember, PLACEHOLDER_MEMBER_NAME } from "@/lib/member";
import { getCheckinSettings } from "@/lib/settings";

export type CheckinState = { error?: string } | null;

/** お客様のスマホからのチェックイン(NFC / QR → ログイン済みのときだけ)。何度押しても予約・受付待ちは増えない */
export async function selfCheckIn(_: CheckinState, fd: FormData): Promise<CheckinState> {
  const member = await getMember();
  if (!member) return { error: "ログインの有効期限が切れました。もう一度 LINE でログインしてください" };
  if (!(await getCheckinSettings()).enabled) return { error: "現在チェックインは受け付けていません。スタッフにお声がけください" };

  // LINE の表示名で仮登録のままなら本名を入れてもらう(電話番号は任意)
  const name = String(fd.get("name") ?? "").trim().slice(0, 50);
  const phone = String(fd.get("phone") ?? "").normalize("NFKC").replace(/[^\d+-]/g, "").slice(0, 20);
  if (member.name === PLACEHOLDER_MEMBER_NAME && !name) return { error: "お名前を入力してください" };
  if (name && name !== member.name) await db.update(customers).set({ name, ...(phone ? { phone } : {}) }).where(eq(customers.id, member.id));
  else if (phone && !member.phone) await db.update(customers).set({ phone }).where(eq(customers.id, member.id));

  const result = await performCheckIn({ customerId: member.id, method: "self", actor: `customer:${member.id}` });
  if (!result) return { error: "チェックインできませんでした。スタッフにお声がけください" };
  revalidatePath("/", "layout");
  redirect("/book/checkin?done=1");
}
