import { NextResponse } from "next/server";
import { listProducts } from "@/lib/inventory";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";
export const revalidate = 0;

export async function GET() {
  const products = await listProducts();
  return NextResponse.json({ products });
}
