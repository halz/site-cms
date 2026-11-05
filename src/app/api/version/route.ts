import { connection } from "next/server";
import { currentVersion } from "@/lib/version";

// 開いたままの画面が古い版かどうかを確かめる(認証は proxy で実施済み)
export async function GET() {
  await connection();
  return Response.json({ version: currentVersion() }, { headers: { "Cache-Control": "no-store" } });
}
