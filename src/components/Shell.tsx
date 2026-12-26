"use client";

import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { useState, type ReactNode } from "react";

const PATHS = {
  home: "M4 11l8-7 8 7v9h-5v-6H9v6H4z",
  outlets: "M4 10h16v10H4zM3 10l2-6h14l2 6M10 20v-5h4v5",
  reviews: "M4 5h16v11H11l-5 4v-4H4zM8 9h8M8 12h5",
  monday: "M5 6h14v14H5zM5 10h14M9 3v4M15 3v4",
  guests: "M12 12a4 4 0 100-8 4 4 0 000 8zM4 20c1-4 4-6 8-6s7 2 8 6",
  settings: "M4 7h9M17 7h3M4 17h3M11 17h9M15 4.500v5M9 14.500v5",
} as const;
const Icon = ({ name }: { name: keyof typeof PATHS }) => (
  <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden>
    <path d={PATHS[name]} />
  </svg>
);

const NAV = [
  { href: "/app", label: "Home", icon: "home" },
  { href: "/app/outlets", label: "Outlets", icon: "outlets" },
  { href: "/app/reviews", label: "Reviews", icon: "reviews" },
  { href: "/app/monday", label: "Monday", icon: "monday" },
  { href: "/app/guests", label: "Guests", icon: "guests" },
  { href: "/app/settings", label: "Settings", icon: "settings" },
] as const;

export function Shell({ who, isDemo, held, children }: { who: string; isDemo: boolean; held: number; children: ReactNode }) {
  const path = usePathname();
  const router = useRouter();
  const [more, setMore] = useState(false);
  const on = (href: string) => (href === "/app" ? path === href : path.startsWith(href));

  async function signOut() {
    await fetch("/api/auth/logout", { method: "POST" });
    router.push("/");
    router.refresh();
  }
  const Held = () =>
    held > 0 ? (
      <span className="rounded-full bg-fix px-1.5 text-xs font-bold leading-5 text-white" aria-label={`${held} waiting for you`}>
        {held}
      </span>
    ) : null;

  return (
    <div className="min-h-dvh lg:grid lg:grid-cols-[232px_1fr]">
      <a href="#main" className="btn btn-ink sr-only focus:not-sr-only focus:fixed focus:left-3 focus:top-3 focus:z-50">
        Skip to content
      </a>

      <aside className="no-print hidden bg-yellow lg:block">
        <div className="sticky top-0 flex h-dvh flex-col px-4 py-7">
          <Link href="/app" className="px-3 text-2xl font-black tracking-[-0.04em]">GuestWhat</Link>
          <nav aria-label="Main" className="mt-9 grid gap-1">
            {NAV.map((n) => (
              <Link
                key={n.href}
                href={n.href}
                aria-current={on(n.href) ? "page" : undefined}
                className={`flex min-h-11 items-center gap-3 rounded-[10px] px-3 font-bold ${on(n.href) ? "bg-ink text-white" : "hover:bg-yellow-deep"}`}
              >
                <Icon name={n.icon} />
                <span className="flex-1">{n.label}</span>
                {n.icon === "reviews" && <Held />}
              </Link>
            ))}
          </nav>
          <div className="mt-auto px-3 text-sm">
            <p className="truncate font-bold">{who}</p>
            <button onClick={signOut} className="mt-1 min-h-8 underline underline-offset-4">Sign out</button>
          </div>
        </div>
      </aside>

      <header className="no-print flex items-center justify-between bg-yellow px-4 py-3 lg:hidden">
        <Link href="/app" className="text-xl font-black tracking-[-0.04em]">GuestWhat</Link>
        <button onClick={signOut} className="min-h-10 text-sm font-bold underline underline-offset-4">Sign out</button>
      </header>

      <div className="min-w-0">
        {isDemo && (
          <p className="no-print bg-ink px-4 py-2 text-center text-sm text-white">
            Demo with made-up brands and reviews. It resets every day, and nothing is sent to Google.
          </p>
        )}
        <main id="main" className="mx-auto max-w-[1180px] px-4 pb-28 pt-7 sm:px-8 lg:pb-16 lg:pt-10">{children}</main>
      </div>

      {more && (
        <div className="no-print fixed inset-0 z-30 bg-ink/40 lg:hidden" onClick={() => setMore(false)}>
          <nav aria-label="More" className="absolute inset-x-0 bottom-[68px] grid gap-1 rounded-t-2xl bg-white p-4">
            {NAV.slice(4).map((n) => (
              <Link key={n.href} href={n.href} className="flex min-h-12 items-center gap-3 rounded-[10px] px-3 font-bold hover:bg-wash">
                <Icon name={n.icon} />
                {n.label}
              </Link>
            ))}
          </nav>
        </div>
      )}
      <nav aria-label="Main" className="no-print fixed inset-x-0 bottom-0 z-40 grid grid-cols-5 border-t border-line bg-white pb-[env(safe-area-inset-bottom)] lg:hidden">
        {NAV.slice(0, 4).map((n) => (
          <Link
            key={n.href}
            href={n.href}
            onClick={() => setMore(false)}
            aria-current={on(n.href) ? "page" : undefined}
            className={`relative grid min-h-[67px] place-content-center justify-items-center gap-1 text-xs font-bold ${on(n.href) ? "text-ink" : "text-soft"}`}
          >
            <span className={`rounded-full px-3.5 py-1 ${on(n.href) ? "bg-yellow" : ""}`}><Icon name={n.icon} /></span>
            {n.label}
            {n.icon === "reviews" && held > 0 && <span className="absolute right-3 top-1.5"><Held /></span>}
          </Link>
        ))}
        <button
          onClick={() => setMore((v) => !v)}
          aria-expanded={more}
          className={`grid min-h-[67px] place-content-center justify-items-center gap-1 text-xs font-bold ${on("/app/guests") || on("/app/settings") ? "text-ink" : "text-soft"}`}
        >
          <span className={`rounded-full px-3.5 py-1 ${on("/app/guests") || on("/app/settings") ? "bg-yellow" : ""}`}>
            <svg width="22" height="22" viewBox="0 0 24 24" fill="currentColor" aria-hidden><circle cx="5" cy="12" r="2" /><circle cx="12" cy="12" r="2" /><circle cx="19" cy="12" r="2" /></svg>
          </span>
          More
        </button>
      </nav>
    </div>
  );
}
