"use client";

import { useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { AlertTriangle, ArrowUpRight, Loader2, RotateCcw, X } from "lucide-react";

export default function DashboardActions() {
  const router = useRouter();
  const [confirmOpen, setConfirmOpen] = useState(false);
  const [resetting, setResetting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const handleReset = async () => {
    setResetting(true);
    setError(null);
    try {
      const res = await fetch("/api/paper/reset", {
        method: "POST",
      });
      const data = await res.json();
      if (!res.ok) {
        throw new Error(data.error || "Failed to reset portfolio.");
      }
      setConfirmOpen(false);
      router.refresh();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to reset portfolio.");
    } finally {
      setResetting(false);
    }
  };

  return (
    <>
      <div className="flex flex-wrap items-center gap-2.5">
        <button
          type="button"
          onClick={() => {
            setError(null);
            setConfirmOpen(true);
          }}
          className="inline-flex h-9 cursor-pointer items-center gap-1.5 rounded-lg border border-border-default bg-inset px-3.5 text-xs font-medium text-text-secondary transition-colors hover:border-bear/50 hover:text-bear-bright"
        >
          <RotateCcw className="h-3.5 w-3.5" aria-hidden="true" />
          Reset Portfolio
        </button>

        <Link
          href="/trade"
          className="inline-flex h-9 items-center gap-1.5 rounded-lg bg-brand px-4 text-xs font-semibold text-canvas transition-colors hover:bg-brand-hover"
        >
          Open Terminal
          <ArrowUpRight className="h-3.5 w-3.5" aria-hidden="true" />
        </Link>
      </div>

      {confirmOpen && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label="Reset paper trading portfolio"
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 px-4 backdrop-blur-[2px]"
        >
          <button
            type="button"
            aria-label="Close confirmation dialog"
            className="absolute inset-0 cursor-default"
            onClick={() => !resetting && setConfirmOpen(false)}
          />
          <div className="relative z-10 w-full max-w-md rounded-2xl border border-border-default bg-elevated p-6 shadow-2xl">
            <div className="flex items-start justify-between gap-3">
              <div className="flex items-center gap-2.5">
                <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl border border-bear/30 bg-bear/10 text-bear-bright">
                  <AlertTriangle className="h-4 w-4" aria-hidden="true" />
                </span>
                <div>
                  <h2 className="font-display text-base font-bold text-text-primary">
                    Reset portfolio?
                  </h2>
                  <p className="text-xs text-text-muted">This action cannot be undone.</p>
                </div>
              </div>
              <button
                type="button"
                disabled={resetting}
                onClick={() => setConfirmOpen(false)}
                aria-label="Close"
                className="rounded-lg p-1 text-text-muted hover:bg-surface hover:text-text-primary disabled:opacity-50"
              >
                <X className="h-4 w-4" aria-hidden="true" />
              </button>
            </div>

            <p className="mt-4 text-xs leading-relaxed text-text-secondary">
              Your virtual cash balance will be reset to{" "}
              <span className="font-mono font-semibold text-text-primary">₹1,00,000.00</span>, and
              all open positions and order history will be permanently deleted.
            </p>

            {error && (
              <p
                role="alert"
                className="mt-3 rounded-lg border border-bear/30 bg-bear/10 px-3 py-2 text-xs text-bear-bright"
              >
                {error}
              </p>
            )}

            <div className="mt-6 flex items-center justify-end gap-2.5">
              <button
                type="button"
                disabled={resetting}
                onClick={() => setConfirmOpen(false)}
                className="h-9 cursor-pointer rounded-lg border border-border-default bg-surface px-4 text-xs font-medium text-text-secondary transition-colors hover:text-text-primary disabled:opacity-50"
              >
                Cancel
              </button>
              <button
                type="button"
                disabled={resetting}
                onClick={handleReset}
                className="inline-flex h-9 cursor-pointer items-center gap-1.5 rounded-lg bg-bear px-4 text-xs font-semibold text-white transition-colors hover:bg-bear-bright disabled:cursor-not-allowed disabled:opacity-60"
              >
                {resetting && <Loader2 className="h-3.5 w-3.5 animate-spin" aria-hidden="true" />}
                {resetting ? "Resetting..." : "Yes, Reset Portfolio"}
              </button>
            </div>
          </div>
        </div>
      )}
    </>
  );
}
