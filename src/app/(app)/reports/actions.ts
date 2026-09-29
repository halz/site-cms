"use server";

import { revalidatePath } from "next/cache";
import { requireAuth } from "@/lib/auth";
import { closeDay } from "@/lib/data/reports";
import { isValidDate } from "@/lib/domain/time";

export async function closeDayAction(date: string) {
  await requireAuth();
  if (!isValidDate(date)) return;
  await closeDay(date);
  revalidatePath("/", "layout");
}
