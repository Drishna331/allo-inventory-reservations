# Allo Inventory Reservations

Focused take-home implementation of checkout-time inventory reservations for a multi-warehouse retailer.

## What is included

- Next.js App Router application with TypeScript.
- Prisma data model for products, warehouses, stock levels, reservations, and idempotency keys.
- PostgreSQL-backed API endpoints:
  - `GET /api/products`
  - `GET /api/warehouses`
  - `POST /api/reservations`
  - `GET /api/reservations/:id`
  - `POST /api/reservations/:id/confirm`
  - `POST /api/reservations/:id/release`
  - `POST /api/cron/release-expired`
- Product listing UI with warehouse-level available stock.
- Reservation checkout UI with countdown, confirm, cancel, and visible 409/410 errors.
- Seed data for three products across three warehouses.

## Local setup

Use a hosted PostgreSQL database such as Supabase, Neon, Railway, or another managed Postgres provider.

1. Install dependencies:

   ```bash
   npm install
   ```

2. Copy env vars:

   ```bash
   cp .env.example .env
   ```

3. Set `DATABASE_URL` in `.env`.

   Example:

   ```bash
   DATABASE_URL="postgresql://USER:PASSWORD@HOST:5432/DATABASE?sslmode=require"
   RESERVATION_TTL_MINUTES="10"
   CRON_SECRET="replace-with-a-long-random-string"
   ```

4. Run migrations and seed:

   ```bash
   npm run prisma:deploy
   npm run db:seed
   ```

5. Start the app:

   ```bash
   npm run dev
   ```

## Concurrency model

The critical reservation operation is implemented in `src/lib/inventory.ts`.

When creating a reservation, the API does not read available stock and then write later. It performs a single conditional update inside a database transaction:

```sql
UPDATE stock_levels
SET reserved_units = reserved_units + quantity
WHERE product_id = ...
  AND warehouse_id = ...
  AND total_units - reserved_units >= quantity
RETURNING id
```

Postgres row-level locking makes that update atomic. If two requests race for the last available unit, one update wins and increments `reserved_units`; the second update re-checks the `WHERE` predicate after the first commit and returns no rows, so the API returns `409`.

Confirm and release also use atomic reservation status transitions before adjusting stock. That prevents duplicate confirm/release calls from decrementing stock twice.

## Expiry mechanism

Pending reservations have an `expires_at` timestamp. Expired reservations are released in two ways:

- Lazy cleanup on reads and mutations via `releaseExpiredReservations()`.
- A cron-safe endpoint at `POST /api/cron/release-expired`.

In production on Vercel, I would configure Vercel Cron to call that endpoint every minute with:

```http
Authorization: Bearer $CRON_SECRET
```

Lazy cleanup means the system stays correct even if the cron job is delayed. The cron job keeps inventory availability fresh when traffic is low.

## Idempotency

The reserve and confirm endpoints support an `Idempotency-Key` header.

For a repeated request with the same key and same route/body, the API returns the stored response. If the same key is reused with a different request body, the API returns `409`.

The current implementation stores the completed response in Postgres. With more time, I would harden this further by inserting an in-progress idempotency record before side effects and making concurrent duplicate requests wait on or observe that record. For this exercise, the primary concurrency guarantee is enforced at the stock mutation layer.

## Trade-offs and next steps

- I used Postgres row-level locking through conditional updates rather than Redis locks. It is simpler, durable, and keeps the inventory invariant in the database.
- The UI is intentionally functional and compact instead of highly styled.
- The release endpoint is not idempotency-key backed because release is naturally safe once the reservation is already released.
- There is no auth or customer/cart model. Reservations are anonymous for the exercise.
- I would add API integration tests against a disposable Postgres database before calling this production-ready.
- I would add observability around reservation creation, 409 rates, expiry releases, and confirm latency.

## Deployment notes

For Vercel:

1. Add `DATABASE_URL`, `RESERVATION_TTL_MINUTES`, and `CRON_SECRET` as environment variables.
2. Run `npm run prisma:deploy` during deployment or from a one-off job.
3. Run `npm run db:seed` once against the hosted database.
4. Add a Vercel Cron schedule for `/api/cron/release-expired`.
