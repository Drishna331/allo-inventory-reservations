"use client";

import Link from "next/link";
import { useCallback, useEffect, useMemo, useState } from "react";
import type { Reservation } from "@/types";

type Props = {
  id: string;
};

type ReservationResponse = {
  reservation: Reservation;
  error?: string;
};

export function ReservationView({ id }: Props) {
  const [reservation, setReservation] = useState<Reservation | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState<"confirm" | "release" | null>(null);
  const [now, setNow] = useState(() => Date.now());

  const loadReservation = useCallback(async () => {
    const response = await fetch(`/api/reservations/${id}`, { cache: "no-store" });
    const data = (await response.json()) as ReservationResponse;

    if (!response.ok) {
      setError(data.error ?? "Reservation could not be loaded.");
      return;
    }

    setReservation(data.reservation);
    setError(null);
  }, [id]);

  useEffect(() => {
    void loadReservation();
  }, [loadReservation]);

  useEffect(() => {
    const interval = window.setInterval(() => setNow(Date.now()), 1000);
    return () => window.clearInterval(interval);
  }, []);

  const secondsRemaining = useMemo(() => {
    if (!reservation) {
      return 0;
    }

    return Math.max(0, Math.floor((new Date(reservation.expiresAt).getTime() - now) / 1000));
  }, [now, reservation]);

  async function mutate(action: "confirm" | "release") {
    setBusy(action);
    setError(null);

    const response = await fetch(`/api/reservations/${id}/${action}`, {
      method: "POST",
      headers: action === "confirm" ? { "Idempotency-Key": crypto.randomUUID() } : undefined
    });
    const data = (await response.json()) as ReservationResponse;
    setBusy(null);

    if (!response.ok) {
      setError(data.error ?? "Reservation update failed.");
      await loadReservation();
      return;
    }

    setReservation(data.reservation);
  }

  return (
    <main className="min-h-screen bg-paper">
      <header className="border-b border-line bg-white">
        <div className="mx-auto max-w-3xl px-5 py-5">
          <Link className="text-sm font-medium text-moss underline-offset-4 hover:underline" href="/">
            Back to inventory
          </Link>
          <h1 className="mt-2 text-2xl font-semibold">Checkout reservation</h1>
        </div>
      </header>

      <section className="mx-auto max-w-3xl px-5 py-8">
        {error ? (
          <div className="mb-5 border border-clay bg-white px-4 py-3 text-sm font-medium text-clay">{error}</div>
        ) : null}

        {!reservation ? (
          <div className="border border-line bg-white p-6">Loading reservation...</div>
        ) : (
          <div className="border border-line bg-white p-6">
            <div className="flex flex-wrap items-start justify-between gap-4">
              <div>
                <p className="text-sm font-medium uppercase tracking-wide text-moss">{reservation.productSku}</p>
                <h2 className="mt-1 text-2xl font-semibold">{reservation.productName}</h2>
                <p className="mt-2 text-neutral-600">
                  {reservation.quantity} unit{reservation.quantity === 1 ? "" : "s"} held at{" "}
                  {reservation.warehouseName} ({reservation.warehouseCode})
                </p>
              </div>

              <div className="min-w-36 border border-line bg-sky px-4 py-3 text-center">
                <p className="text-xs font-medium uppercase tracking-wide text-neutral-600">Status</p>
                <p className="mt-1 text-lg font-semibold capitalize">{reservation.status}</p>
              </div>
            </div>

            <div className="mt-8 border-y border-line py-6">
              <p className="text-sm font-medium text-neutral-600">Time remaining</p>
              <p className="mt-2 text-5xl font-semibold tabular-nums text-ink">
                {formatDuration(secondsRemaining)}
              </p>
              <p className="mt-2 text-sm text-neutral-500">
                Expires at {new Date(reservation.expiresAt).toLocaleString()}
              </p>
            </div>

            <div className="mt-6 flex flex-col gap-3 sm:flex-row">
              <button
                className="focus-ring bg-moss px-5 py-3 font-semibold text-white disabled:cursor-not-allowed disabled:bg-neutral-400"
                disabled={reservation.status !== "pending" || busy !== null}
                onClick={() => void mutate("confirm")}
              >
                {busy === "confirm" ? "Confirming..." : "Confirm purchase"}
              </button>
              <button
                className="focus-ring border border-line bg-white px-5 py-3 font-semibold text-ink disabled:cursor-not-allowed disabled:text-neutral-400"
                disabled={reservation.status !== "pending" || busy !== null}
                onClick={() => void mutate("release")}
              >
                {busy === "release" ? "Cancelling..." : "Cancel"}
              </button>
            </div>
          </div>
        )}
      </section>
    </main>
  );
}

function formatDuration(seconds: number) {
  const minutes = Math.floor(seconds / 60);
  const remainder = seconds % 60;
  return `${String(minutes).padStart(2, "0")}:${String(remainder).padStart(2, "0")}`;
}
