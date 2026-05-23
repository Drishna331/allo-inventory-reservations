import { NextResponse } from "next/server";
import { jsonError } from "@/lib/http";
import { getReservation } from "@/lib/inventory";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";
export const revalidate = 0;

type Params = { params: { id: string } };

export async function GET(_request: Request, { params }: Params) {
  const reservation = await getReservation(params.id);

  if (!reservation) {
    return jsonError("Reservation not found.", 404);
  }

  return NextResponse.json({ reservation });
}
