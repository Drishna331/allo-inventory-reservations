import { NextResponse } from "next/server";
import { jsonError } from "@/lib/http";
import { getIdempotentResponse, requestHash, saveIdempotentResponse } from "@/lib/idempotency";
import { confirmReservation } from "@/lib/inventory";
import { prisma } from "@/lib/prisma";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";
export const revalidate = 0;

type Params = { params: { id: string } };

export async function POST(request: Request, { params }: Params) {
  const idempotencyKey = request.headers.get("Idempotency-Key");
  const route = `POST /api/reservations/${params.id}/confirm`;
  const hash = requestHash({ id: params.id });

  const replay = await getIdempotentResponse(idempotencyKey, route, hash);
  if (replay === "conflict") {
    return jsonError("Idempotency-Key was reused with a different request.", 409);
  }
  if (replay) {
    return NextResponse.json(replay.body, { status: replay.statusCode });
  }

  const result = await confirmReservation(params.id);

  if (!result.ok) {
    const body = { error: result.error };
    await saveIdempotentResponse(prisma, idempotencyKey, route, hash, result.statusCode, body);
    return NextResponse.json(body, { status: result.statusCode });
  }

  const body = { reservation: result.reservation };
  await saveIdempotentResponse(prisma, idempotencyKey, route, hash, 200, body);
  return NextResponse.json(body);
}
