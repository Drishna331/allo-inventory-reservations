import { NextResponse } from "next/server";
import { ZodError } from "zod";
import { jsonError } from "@/lib/http";
import { getIdempotentResponse, requestHash, saveIdempotentResponse } from "@/lib/idempotency";
import { createReservation } from "@/lib/inventory";
import { prisma } from "@/lib/prisma";
import { createReservationSchema } from "@/lib/validation";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";
export const revalidate = 0;

export async function POST(request: Request) {
  const rawBody = await request.json().catch(() => null);
  const idempotencyKey = request.headers.get("Idempotency-Key");
  const route = "POST /api/reservations";
  const hash = requestHash(rawBody);

  const replay = await getIdempotentResponse(idempotencyKey, route, hash);
  if (replay === "conflict") {
    return jsonError("Idempotency-Key was reused with a different request body.", 409);
  }
  if (replay) {
    return NextResponse.json(replay.body, { status: replay.statusCode });
  }

  try {
    const input = createReservationSchema.parse(rawBody);
    const result = await createReservation(input);

    if (!result.ok) {
      const body = { error: result.error };
      await saveIdempotentResponse(
        prisma,
        idempotencyKey,
        route,
        hash,
        result.statusCode,
        body
      );
      return NextResponse.json(body, { status: result.statusCode });
    }

    const body = { reservation: result.reservation };
    const status = result.statusCode ?? 200;
    await saveIdempotentResponse(prisma, idempotencyKey, route, hash, status, body);
    return NextResponse.json(body, { status });
  } catch (error) {
    if (error instanceof ZodError) {
      return NextResponse.json({ error: "Invalid reservation request.", issues: error.issues }, { status: 400 });
    }

    throw error;
  }
}
