import { NextResponse } from "next/server";
import { releaseReservation } from "@/lib/inventory";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";
export const revalidate = 0;

type Params = { params: { id: string } };

export async function POST(_request: Request, { params }: Params) {
  const result = await releaseReservation(params.id);

  if (!result.ok) {
    return NextResponse.json({ error: result.error }, { status: result.statusCode });
  }

  return NextResponse.json({ reservation: result.reservation });
}
