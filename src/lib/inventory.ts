import { Prisma, ReservationStatus } from "@prisma/client";
import { prisma } from "@/lib/prisma";
import type { CreateReservationInput } from "@/lib/validation";

export type ProductRow = {
  id: string;
  sku: string;
  name: string;
  description: string;
  warehouses: Array<{
    id: string;
    code: string;
    name: string;
    city: string;
    totalUnits: number;
    reservedUnits: number;
    availableUnits: number;
  }>;
};

type ReservationRow = {
  id: string;
  productId: string;
  warehouseId: string;
  quantity: number;
  status: ReservationStatus;
  expiresAt: Date;
  productName: string;
  productSku: string;
  warehouseName: string;
  warehouseCode: string;
};

type MutateResult =
  | { ok: true; reservation: ReservationRow; statusCode?: number }
  | { ok: false; statusCode: 404 | 409 | 410; error: string };

const ttlMinutes = Number(process.env.RESERVATION_TTL_MINUTES ?? "10");

export async function releaseExpiredReservations(tx: Prisma.TransactionClient = prisma) {
  await tx.$executeRaw`
    WITH expired AS (
      UPDATE reservations
      SET status = 'released',
          released_at = NOW(),
          updated_at = NOW()
      WHERE status = 'pending'
        AND expires_at <= NOW()
      RETURNING product_id, warehouse_id, quantity
    ),
    totals AS (
      SELECT product_id, warehouse_id, SUM(quantity)::int AS quantity
      FROM expired
      GROUP BY product_id, warehouse_id
    )
    UPDATE stock_levels AS stock
    SET reserved_units = GREATEST(stock.reserved_units - totals.quantity, 0),
        updated_at = NOW()
    FROM totals
    WHERE stock.product_id = totals.product_id
      AND stock.warehouse_id = totals.warehouse_id
  `;
}

export async function listProducts(): Promise<ProductRow[]> {
  await releaseExpiredReservations();

  const rows = await prisma.stockLevel.findMany({
    include: { product: true, warehouse: true },
    orderBy: [{ product: { name: "asc" } }, { warehouse: { code: "asc" } }]
  });

  const products = new Map<string, ProductRow>();

  for (const row of rows) {
    const product =
      products.get(row.productId) ??
      ({
        id: row.productId,
        sku: row.product.sku,
        name: row.product.name,
        description: row.product.description,
        warehouses: []
      } satisfies ProductRow);

    product.warehouses.push({
      id: row.warehouseId,
      code: row.warehouse.code,
      name: row.warehouse.name,
      city: row.warehouse.city,
      totalUnits: row.totalUnits,
      reservedUnits: row.reservedUnits,
      availableUnits: row.totalUnits - row.reservedUnits
    });

    products.set(row.productId, product);
  }

  return Array.from(products.values());
}

export async function listWarehouses() {
  return prisma.warehouse.findMany({ orderBy: { code: "asc" } });
}

export async function getReservation(id: string): Promise<ReservationRow | null> {
  await releaseExpiredReservations();

  const reservation = await prisma.reservation.findUnique({
    where: { id },
    include: { product: true, warehouse: true }
  });

  if (!reservation) {
    return null;
  }

  return toReservationRow(reservation);
}

export async function createReservation(input: CreateReservationInput): Promise<MutateResult> {
  return prisma.$transaction(async (tx) => {
    await releaseExpiredReservations(tx);

    const updated = await tx.$queryRaw<Array<{ id: string }>>`
      UPDATE stock_levels
      SET reserved_units = reserved_units + ${input.quantity},
          updated_at = NOW()
      WHERE product_id = ${input.productId}::uuid
        AND warehouse_id = ${input.warehouseId}::uuid
        AND total_units - reserved_units >= ${input.quantity}
      RETURNING id
    `;

    if (updated.length !== 1) {
      return {
        ok: false,
        statusCode: 409,
        error: "Not enough available stock for this warehouse."
      };
    }

    const expiresAt = new Date(Date.now() + ttlMinutes * 60 * 1000);
    const reservation = await tx.reservation.create({
      data: {
        productId: input.productId,
        warehouseId: input.warehouseId,
        quantity: input.quantity,
        expiresAt
      },
      include: { product: true, warehouse: true }
    });

    return { ok: true, reservation: toReservationRow(reservation), statusCode: 201 };
  });
}

export async function confirmReservation(id: string): Promise<MutateResult> {
  return prisma.$transaction(async (tx) => {
    await releaseExpiredReservations(tx);

    const transitioned = await tx.$queryRaw<Array<{ id: string; product_id: string; warehouse_id: string; quantity: number }>>`
      UPDATE reservations
      SET status = 'confirmed',
          confirmed_at = NOW(),
          updated_at = NOW()
      WHERE id = ${id}::uuid
        AND status = 'pending'
        AND expires_at > NOW()
      RETURNING id, product_id, warehouse_id, quantity
    `;

    if (transitioned.length !== 1) {
      const current = await tx.reservation.findUnique({
        where: { id },
        include: { product: true, warehouse: true }
      });

      if (!current) {
        return { ok: false, statusCode: 404, error: "Reservation not found." };
      }

      if (current.status === "confirmed") {
        return { ok: true, reservation: toReservationRow(current) };
      }

      return {
        ok: false,
        statusCode: 410,
        error: "Reservation has expired or has already been released."
      };
    }

    await tx.$executeRaw`
      UPDATE stock_levels
      SET total_units = total_units - ${transitioned[0].quantity},
          reserved_units = reserved_units - ${transitioned[0].quantity},
          updated_at = NOW()
      WHERE product_id = ${transitioned[0].product_id}::uuid
        AND warehouse_id = ${transitioned[0].warehouse_id}::uuid
    `;

    const confirmed = await tx.reservation.findUniqueOrThrow({
      where: { id },
      include: { product: true, warehouse: true }
    });

    return { ok: true, reservation: toReservationRow(confirmed) };
  });
}

export async function releaseReservation(id: string): Promise<MutateResult> {
  return prisma.$transaction(async (tx) => {
    await releaseExpiredReservations(tx);

    const transitioned = await tx.$queryRaw<Array<{ product_id: string; warehouse_id: string; quantity: number }>>`
      UPDATE reservations
      SET status = 'released',
          released_at = NOW(),
          updated_at = NOW()
      WHERE id = ${id}::uuid
        AND status = 'pending'
      RETURNING product_id, warehouse_id, quantity
    `;

    if (transitioned.length !== 1) {
      const current = await tx.reservation.findUnique({
        where: { id },
        include: { product: true, warehouse: true }
      });

      if (!current) {
        return { ok: false, statusCode: 404, error: "Reservation not found." };
      }

      if (current.status === "released") {
        return { ok: true, reservation: toReservationRow(current) };
      }

      return {
        ok: false,
        statusCode: 409,
        error: "Confirmed reservations cannot be released."
      };
    }

    await tx.$executeRaw`
      UPDATE stock_levels
      SET reserved_units = GREATEST(reserved_units - ${transitioned[0].quantity}, 0),
          updated_at = NOW()
      WHERE product_id = ${transitioned[0].product_id}::uuid
        AND warehouse_id = ${transitioned[0].warehouse_id}::uuid
    `;

    const released = await tx.reservation.findUniqueOrThrow({
      where: { id },
      include: { product: true, warehouse: true }
    });

    return { ok: true, reservation: toReservationRow(released) };
  });
}

function toReservationRow(
  reservation: Prisma.ReservationGetPayload<{ include: { product: true; warehouse: true } }>
): ReservationRow {
  return {
    id: reservation.id,
    productId: reservation.productId,
    warehouseId: reservation.warehouseId,
    quantity: reservation.quantity,
    status: reservation.status,
    expiresAt: reservation.expiresAt,
    productName: reservation.product.name,
    productSku: reservation.product.sku,
    warehouseName: reservation.warehouse.name,
    warehouseCode: reservation.warehouse.code
  };
}
