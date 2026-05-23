"use client";

import { useEffect, useMemo, useState } from "react";
import { useRouter } from "next/navigation";
import type { Product } from "@/types";

type ProductsResponse = {
  products: Product[];
};

export function ProductList() {
  const router = useRouter();
  const [products, setProducts] = useState<Product[]>([]);
  const [selectedWarehouses, setSelectedWarehouses] = useState<Record<string, string>>({});
  const [quantities, setQuantities] = useState<Record<string, number>>({});
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const [reserving, setReserving] = useState<string | null>(null);

  async function loadProducts() {
    const response = await fetch("/api/products", { cache: "no-store" });
    const data = (await response.json()) as ProductsResponse;
    setProducts(data.products);
    setSelectedWarehouses((current) => {
      const next = { ...current };
      for (const product of data.products) {
        next[product.id] ??= product.warehouses[0]?.id ?? "";
      }
      return next;
    });
    setLoading(false);
  }

  useEffect(() => {
    void loadProducts().catch(() => {
      setError("Could not load products. Check the database connection and seed data.");
      setLoading(false);
    });
  }, []);

  const totalAvailable = useMemo(
    () =>
      products.reduce(
        (sum, product) =>
          sum + product.warehouses.reduce((warehouseSum, warehouse) => warehouseSum + warehouse.availableUnits, 0),
        0
      ),
    [products]
  );

  async function reserve(product: Product) {
    setError(null);
    setReserving(product.id);

    const warehouseId = selectedWarehouses[product.id];
    const quantity = quantities[product.id] ?? 1;

    const response = await fetch("/api/reservations", {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        "Idempotency-Key": crypto.randomUUID()
      },
      body: JSON.stringify({ productId: product.id, warehouseId, quantity })
    });

    const data = await response.json();
    setReserving(null);

    if (!response.ok) {
      setError(data.error ?? "Reservation failed.");
      await loadProducts();
      return;
    }

    router.push(`/reservations/${data.reservation.id}`);
  }

  return (
    <main className="min-h-screen">
      <header className="border-b border-line bg-white">
        <div className="mx-auto flex max-w-6xl items-center justify-between px-5 py-5">
          <div>
            <p className="text-sm font-medium uppercase tracking-wide text-moss">Allo checkout holds</p>
            <h1 className="mt-1 text-2xl font-semibold text-ink">Inventory reservations</h1>
          </div>
          <div className="text-right">
            <p className="text-sm text-neutral-500">Available units</p>
            <p className="text-2xl font-semibold text-moss">{loading ? "..." : totalAvailable}</p>
          </div>
        </div>
      </header>

      <section className="mx-auto max-w-6xl px-5 py-8">
        {error ? (
          <div className="mb-5 border border-clay bg-white px-4 py-3 text-sm font-medium text-clay">{error}</div>
        ) : null}

        {loading ? (
          <div className="border border-line bg-white p-6">Loading inventory...</div>
        ) : (
          <div className="grid gap-4">
            {products.map((product) => (
              <article key={product.id} className="border border-line bg-white p-5">
                <div className="grid gap-5 lg:grid-cols-[1fr_320px] lg:items-start">
                  <div>
                    <div className="flex flex-wrap items-center gap-2">
                      <h2 className="text-xl font-semibold">{product.name}</h2>
                      <span className="border border-line px-2 py-1 text-xs font-medium text-neutral-600">{product.sku}</span>
                    </div>
                    <p className="mt-2 max-w-2xl text-sm text-neutral-600">{product.description}</p>

                    <div className="mt-5 grid gap-3 md:grid-cols-3">
                      {product.warehouses.map((warehouse) => (
                        <div key={warehouse.id} className="border border-line bg-paper p-3">
                          <div className="flex items-center justify-between gap-3">
                            <p className="font-medium">{warehouse.code}</p>
                            <p className="text-lg font-semibold text-moss">{warehouse.availableUnits}</p>
                          </div>
                          <p className="mt-1 text-sm text-neutral-600">{warehouse.city}</p>
                          <p className="mt-2 text-xs text-neutral-500">
                            {warehouse.totalUnits} total, {warehouse.reservedUnits} held
                          </p>
                        </div>
                      ))}
                    </div>
                  </div>

                  <div className="border border-line bg-paper p-4">
                    <label className="block text-sm font-medium" htmlFor={`warehouse-${product.id}`}>
                      Warehouse
                    </label>
                    <select
                      id={`warehouse-${product.id}`}
                      className="focus-ring mt-2 w-full border border-line bg-white px-3 py-2"
                      value={selectedWarehouses[product.id] ?? ""}
                      onChange={(event) =>
                        setSelectedWarehouses((current) => ({ ...current, [product.id]: event.target.value }))
                      }
                    >
                      {product.warehouses.map((warehouse) => (
                        <option key={warehouse.id} value={warehouse.id}>
                          {warehouse.code} - {warehouse.availableUnits} available
                        </option>
                      ))}
                    </select>

                    <label className="mt-4 block text-sm font-medium" htmlFor={`quantity-${product.id}`}>
                      Quantity
                    </label>
                    <input
                      id={`quantity-${product.id}`}
                      className="focus-ring mt-2 w-full border border-line bg-white px-3 py-2"
                      min={1}
                      type="number"
                      value={quantities[product.id] ?? 1}
                      onChange={(event) =>
                        setQuantities((current) => ({ ...current, [product.id]: Number(event.target.value) }))
                      }
                    />

                    <button
                      className="focus-ring mt-5 w-full bg-moss px-4 py-3 font-semibold text-white disabled:cursor-not-allowed disabled:bg-neutral-400"
                      disabled={reserving === product.id}
                      onClick={() => void reserve(product)}
                    >
                      {reserving === product.id ? "Reserving..." : "Reserve"}
                    </button>
                  </div>
                </div>
              </article>
            ))}
          </div>
        )}
      </section>
    </main>
  );
}
