"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { LayoutDashboard, LineChart, LogOut } from "lucide-react";
import type { User } from "@supabase/supabase-js";
import { createClient } from "@/lib/supabase/client";

interface AuthHeaderControlsProps {
  /** Optional pre-fetched user from a Server Component to avoid flicker. */
  initialUser?: {
    email?: string;
    name?: string;
    avatarUrl?: string;
  } | null;
  /** Optional compact cash display for guest badge on /trade. */
  guestBadgeLabel?: string;
}

function mapUser(user: User | null) {
  if (!user) return null;
  const meta = user.user_metadata ?? {};
  return {
    email: user.email,
    name:
      (typeof meta.full_name === "string" && meta.full_name) ||
      (typeof meta.name === "string" && meta.name) ||
      user.email?.split("@")[0] ||
      "Trader",
    avatarUrl:
      (typeof meta.avatar_url === "string" && meta.avatar_url) ||
      (typeof meta.picture === "string" && meta.picture) ||
      undefined,
  };
}

export default function AuthHeaderControls({
  initialUser,
  guestBadgeLabel = "Guest (₹1,00,000)",
}: AuthHeaderControlsProps) {
  const pathname = usePathname();
  const router = useRouter();
  const [userInfo, setUserInfo] = useState(initialUser ?? null);
  const [ready, setReady] = useState(initialUser !== undefined);
  const [signingOut, setSigningOut] = useState(false);

  useEffect(() => {
    const supabase = createClient();
    let active = true;

    supabase.auth
      .getUser()
      .then(({ data }) => {
        if (!active) return;
        setUserInfo(mapUser(data.user));
        setReady(true);
      })
      .catch(() => {
        if (active) setReady(true);
      });

    const {
      data: { subscription },
    } = supabase.auth.onAuthStateChange((_event, session) => {
      if (!active) return;
      setUserInfo(mapUser(session?.user ?? null));
      setReady(true);
    });

    return () => {
      active = false;
      subscription.unsubscribe();
    };
  }, []);

  const handleSignOut = async () => {
    setSigningOut(true);
    try {
      const supabase = createClient();
      await supabase.auth.signOut();
      setUserInfo(null);
      if (pathname === "/dashboard" || pathname.startsWith("/dashboard/")) {
        router.push("/");
      }
      router.refresh();
    } finally {
      setSigningOut(false);
    }
  };

  if (!ready) {
    return <div className="h-8 w-28 animate-pulse rounded-lg bg-elevated/60" aria-hidden="true" />;
  }

  if (!userInfo) {
    return (
      <div className="flex items-center gap-2">
        <span className="hidden rounded-full border border-brand/25 bg-brand/10 px-2.5 py-1 font-mono text-[11px] font-semibold text-brand xl:inline-flex">
          {guestBadgeLabel}
        </span>
        <Link
          href="/login"
          className="inline-flex h-8 items-center justify-center rounded-lg bg-text-primary px-3 text-xs font-semibold text-canvas transition-colors hover:bg-white"
        >
          <span className="hidden sm:inline">Sign in with Google</span>
          <span className="sm:hidden">Sign in</span>
        </Link>
      </div>
    );
  }

  const displayLabel = userInfo.name || userInfo.email || "Account";
  const initial = displayLabel.charAt(0).toUpperCase();

  return (
    <div className="flex items-center gap-2">
      <nav aria-label="Account navigation" className="hidden items-center gap-1 sm:flex">
        <Link
          href="/trade"
          className={`inline-flex h-8 items-center gap-1.5 rounded-lg border px-2.5 text-xs font-medium transition-colors ${
            pathname === "/trade"
              ? "border-brand/40 bg-brand/10 text-brand"
              : "border-transparent text-text-secondary hover:border-border-subtle hover:bg-elevated hover:text-text-primary"
          }`}
        >
          <LineChart className="h-3.5 w-3.5" aria-hidden="true" />
          Trade
        </Link>
        <Link
          href="/dashboard"
          className={`inline-flex h-8 items-center gap-1.5 rounded-lg border px-2.5 text-xs font-medium transition-colors ${
            pathname === "/dashboard"
              ? "border-brand/40 bg-brand/10 text-brand"
              : "border-transparent text-text-secondary hover:border-border-subtle hover:bg-elevated hover:text-text-primary"
          }`}
        >
          <LayoutDashboard className="h-3.5 w-3.5" aria-hidden="true" />
          Dashboard
        </Link>
      </nav>

      <Link
        href="/dashboard"
        title={userInfo.email ?? displayLabel}
        className="flex h-8 items-center gap-2 rounded-lg border border-border-subtle bg-inset px-2 text-xs text-text-primary transition-colors hover:border-border-default"
      >
        {userInfo.avatarUrl ? (
          // eslint-disable-next-line @next/next/no-img-element
          <img
            src={userInfo.avatarUrl}
            alt={displayLabel}
            className="h-5 w-5 rounded-full object-cover"
            referrerPolicy="no-referrer"
          />
        ) : (
          <span className="flex h-5 w-5 items-center justify-center rounded-full bg-violet/25 font-mono text-[10px] font-bold text-text-primary">
            {initial}
          </span>
        )}
        <span className="hidden max-w-[120px] truncate font-medium lg:inline">
          {displayLabel}
        </span>
      </Link>

      <button
        type="button"
        onClick={handleSignOut}
        disabled={signingOut}
        title="Sign Out"
        className="inline-flex h-8 cursor-pointer items-center gap-1.5 rounded-lg border border-border-subtle bg-inset px-2.5 text-xs font-medium text-text-secondary transition-colors hover:border-bear/40 hover:text-bear-bright disabled:cursor-not-allowed disabled:opacity-50"
      >
        <LogOut className="h-3.5 w-3.5" aria-hidden="true" />
        <span className="hidden md:inline">Sign Out</span>
      </button>
    </div>
  );
}
