import { createHash } from "node:crypto";
import { Prisma, PrismaClient } from "@prisma/client";
import { prisma } from "@/lib/prisma";

type StoredResponse = {
  statusCode: number;
  body: Prisma.JsonValue;
};

export function requestHash(body: unknown) {
  return createHash("sha256").update(JSON.stringify(body)).digest("hex");
}

export async function getIdempotentResponse(
  key: string | null,
  route: string,
  hash: string
): Promise<StoredResponse | "conflict" | null> {
  if (!key) {
    return null;
  }

  const stored = await prisma.idempotencyKey.findUnique({
    where: { key_route: { key, route } }
  });

  if (!stored) {
    return null;
  }

  if (stored.requestHash !== hash) {
    return "conflict";
  }

  if (stored.statusCode === null || stored.responseJson === null) {
    return null;
  }

  return {
    statusCode: stored.statusCode,
    body: stored.responseJson
  };
}

export async function saveIdempotentResponse(
  tx: PrismaClient | Prisma.TransactionClient,
  key: string | null,
  route: string,
  hash: string,
  statusCode: number,
  body: Prisma.InputJsonValue
) {
  if (!key) {
    return;
  }

  await tx.idempotencyKey.upsert({
    where: { key_route: { key, route } },
    create: {
      key,
      route,
      requestHash: hash,
      statusCode,
      responseJson: body
    },
    update: {
      requestHash: hash,
      statusCode,
      responseJson: body
    }
  });
}
