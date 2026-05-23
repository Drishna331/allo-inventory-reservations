import { NextResponse } from "next/server";
import { jsonError } from "@/lib/http";
import { releaseExpiredReservations } from "@/lib/inventory";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";
export const revalidate = 0;

export async function POST(request: Request) {
  const secret = process.env.CRON_SECRET;

  if (secret && request.headers.get("Authorization") !== `Bearer ${secret}`) {
    return jsonError("Unauthorized.", 401);
  }

  await releaseExpiredReservations();
  return NextResponse.json({ ok: true });
}
