"use client";

import { Suspense, useState } from "react";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { AlertCircle, ArrowRight, Loader2, ShieldCheck } from "lucide-react";
import { createClient } from "@/lib/supabase/client";

function GoogleIcon() {
  return (
    <svg viewBox="0 0 24 24" className="h-4 w-4 shrink-0" aria-hidden="true">
      <path
        fill="#4285F4"
        d="M22.56 12.25c0-.78-.07-1.53-.2-2.25H12v4.26h5.92c-.26 1.37-1.04 2.53-2.21 3.31v2.77h3.57c2.08-1.92 3.28-4.74 3.28-8.09z"
      />
      <path
        fill="#34A853"
        d="M12 23c2.97 0 5.46-.98 7.28-2.66l-3.57-2.77c-.98.66-2.23 1.06-3.71 1.06-2.86 0-5.29-1.93-6.16-4.53H2.18v2.84C3.99 20.53 7.7 23 12 23z"
      />
      <path
        fill="#FBBC05"
        d="M5.84 14.09c-.22-.66-.35-1.36-.35-2.09s.13-1.43.35-2.09V7.07H2.18C1.43 8.55 1 10.22 1 12s.43 3.45 1.18 4.93l3.66-2.84z"
      />
      <path
        fill="#EA4335"
        d="M12 5.38c1.62 0 3.06.56 4.21 1.64l3.15-3.15C17.45 2.09 14.97 1 12 1 7.7 1 3.99 3.47 2.18 7.07l3.66 2.84c.87-2.6 3.3-4.53 6.16-4.53z"
      />
    </svg>
  );
}

function LoginCard() {
  const searchParams = useSearchParams();
  const oauthError = searchParams.get("error");
  const nextParam = searchParams.get("next");
  const safeNext =
    nextParam && nextParam.startsWith("/") && !nextParam.startsWith("//")
      ? nextParam
      : "/dashboard";

  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(
    oauthError === "oauth_failed"
      ? "Google sign-in could not be completed. Please try again."
      : null
  );

  const handleGoogleSignIn = async () => {
    setLoading(true);
    setError(null);
    try {
      const supabase = createClient();
      const redirectTo = `${window.location.origin}/auth/callback?next=${encodeURIComponent(
        safeNext
      )}`;

      const { error: signInError } = await supabase.auth.signInWithOAuth({
        provider: "google",
        options: {
          redirectTo,
        },
      });

      if (signInError) {
        setError(signInError.message);
        setLoading(false);
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to start Google sign-in.");
      setLoading(false);
    }
  };

  return (
    <div className="w-full max-w-md rounded-2xl border border-border-default bg-surface p-7 shadow-2xl sm:p-8">
      <div className="mb-6 flex items-center justify-between">
        <Link
          href="/"
          className="font-display text-lg font-bold tracking-[-0.04em] text-text-primary transition-opacity hover:opacity-85"
        >
          traydelyt<sup className="ml-0.5 text-[9px] font-normal text-text-muted">™</sup>
        </Link>
        <span className="inline-flex items-center gap-1 rounded-full border border-brand/25 bg-brand/10 px-2.5 py-0.5 font-mono text-[10px] font-semibold uppercase tracking-wide text-brand">
          NSE Simulator
        </span>
      </div>

      <h1 className="font-display text-2xl font-bold tracking-[-0.03em] text-text-primary">
        Sign in to save your portfolio
      </h1>
      <p className="mt-2 text-sm leading-relaxed text-text-muted">
        Continue with your Google account to sync your{" "}
        <span className="font-mono text-text-secondary">₹1,00,000</span> virtual cash balance,
        open positions, and full trade history across sessions.
      </p>

      {error && (
        <div
          role="alert"
          className="mt-5 flex items-start gap-2 rounded-lg border border-bear/30 bg-bear/10 px-3 py-2.5 text-xs text-bear-bright"
        >
          <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
          <span>{error}</span>
        </div>
      )}

      <div className="mt-6 space-y-3">
        <button
          type="button"
          onClick={handleGoogleSignIn}
          disabled={loading}
          className="flex h-11 w-full cursor-pointer items-center justify-center gap-2.5 rounded-xl bg-text-primary px-4 text-sm font-semibold text-canvas transition-all hover:bg-white disabled:cursor-not-allowed disabled:opacity-60"
        >
          {loading ? (
            <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />
          ) : (
            <GoogleIcon />
          )}
          <span>{loading ? "Redirecting to Google..." : "Continue with Google"}</span>
        </button>

        <div className="relative flex items-center py-2">
          <div className="flex-1 border-t border-border-subtle" />
          <span className="px-3 font-mono text-[10px] uppercase tracking-wider text-text-muted">
            or
          </span>
          <div className="flex-1 border-t border-border-subtle" />
        </div>

        <Link
          href="/trade"
          className="flex h-11 w-full items-center justify-center gap-2 rounded-xl border border-border-default bg-inset px-4 text-sm font-medium text-text-secondary transition-colors hover:border-border-strong hover:text-text-primary"
        >
          <span>Continue as Guest</span>
          <ArrowRight className="h-4 w-4" aria-hidden="true" />
        </Link>
      </div>

      <div className="mt-6 flex items-start gap-2 rounded-xl border border-border-subtle bg-inset/70 p-3 text-[11px] leading-relaxed text-text-muted">
        <ShieldCheck className="mt-0.5 h-4 w-4 shrink-0 text-brand" aria-hidden="true" />
        <span>
          Guest mode runs locally in your browser with zero account required. Sign in anytime to
          unlock the personal dashboard and persistent cloud history.
        </span>
      </div>
    </div>
  );
}

export default function LoginPage() {
  return (
    <div className="relative flex min-h-dvh flex-col items-center justify-center overflow-hidden bg-canvas px-4 py-12 text-text-primary">
      <div
        aria-hidden="true"
        className="bg-editorial-dots pointer-events-none absolute inset-0 opacity-35 [mask-image:radial-gradient(ellipse_at_center,black_25%,transparent_75%)]"
      />
      <div
        aria-hidden="true"
        className="pointer-events-none absolute -top-24 left-1/2 h-72 w-72 -translate-x-1/2 rounded-full bg-violet/15 blur-3xl"
      />

      <div className="relative z-10 flex w-full flex-col items-center">
        <Suspense
          fallback={
            <div className="w-full max-w-md rounded-2xl border border-border-default bg-surface p-8 text-center text-xs text-text-muted">
              Loading sign-in...
            </div>
          }
        >
          <LoginCard />
        </Suspense>
      </div>
    </div>
  );
}
