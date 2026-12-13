import { audit } from "@/lib/data/audit";
import { runDue } from "@/lib/social/publishing/queue";

export const maxDuration = 120;

export async function GET(request: Request) {
  const secret = process.env.CRON_SECRET;
  if (!secret || request.headers.get("authorization") !== `Bearer ${secret}`) {
    return Response.json({ error: "unauthorized" }, { status: 401 });
  }
  if (request.method !== "GET") return new Response(null, { status: 405 });
  if (process.env.SOCIAL_PUBLISH_ENABLED !== "1" || process.env.VERCEL_ENV === "preview") {
    return Response.json({ error: "disabled" }, { status: 403 });
  }
  const details = await runDue();
  if (details.published || details.review) {
    await audit("system.publish", { actor: "system", targetType: "system", details });
  }
  return Response.json(details, { headers: { "Cache-Control": "no-store" } });
}
