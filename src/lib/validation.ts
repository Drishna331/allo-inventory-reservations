import { z } from "zod";

export const createReservationSchema = z.object({
  productId: z.string().uuid(),
  warehouseId: z.string().uuid(),
  quantity: z.coerce.number().int().positive().max(100)
});

export type CreateReservationInput = z.infer<typeof createReservationSchema>;
