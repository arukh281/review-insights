import type { Metadata } from "next";
import Link from "next/link";
import { PageHead } from "@/components/ui";
import { timeAgo } from "@/lib/dates";
import { prisma } from "@/lib/prisma";
import { getWorkspace } from "@/lib/workspace";
import { Brands } from "./Brands";
import { GoogleConnected } from "./Google";
import { Import } from "./Import";
import { Qr } from "./Qr";

export const metadata: Metadata = { title: "Settings" };

/** Only our own sentences are shown, never the value from the address bar. */
function googleProblem(code: string): string {
  if (code === "access_denied") return "Google was not connected because access was not allowed.";
  if (code === "invalid_state" || code === "missing_code") return "The Google sign-in did not finish. Try connecting again.";
  return "Google could not be connected. Try again in a few minutes.";
}

export default async function Settings({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  const sp = await searchParams;
  const { user, brands, outlets } = await getWorkspace();
  const link = await prisma.googleAccountLink.findFirst({
    where: { ownerId: user.id },
    select: {
      googleAccountEmail: true,
      lastSyncedAt: true,
      lastSyncError: true,
      locations: {
        select: { id: true, locationTitle: true, address: true, businessLocationId: true },
        orderBy: { locationTitle: "asc" },
      },
    },
  });
  const error = typeof sp.google_error === "string" ? sp.google_error : undefined;

  const sections = [
    { id: "google", label: "Google", now: link ? (link.lastSyncError ? "Needs a look" : "Connected") : "Not connected" },
    { id: "brands", label: "Brands and outlets", now: `${outlets.length} ${outlets.length === 1 ? "outlet" : "outlets"}` },
    { id: "qr", label: "QR codes", now: "" },
    { id: "import", label: "Add reviews from a file", now: "" },
  ];
  /** Coming back from Google always lands on the Google part. */
  const wanted = error || sp.google === "connected" ? "google" : sp.s;
  const section = sections.find((s) => s.id === wanted);

  if (!section) {
    return (
      <div className="max-w-[760px]">
        <PageHead title="Settings" />
        <ul className="border-b border-line">
          {sections.map((s) => (
            <li key={s.id} className="border-t border-line">
              <Link href={`/app/settings?s=${s.id}`} className="flex min-h-16 items-center justify-between gap-4 hover:bg-wash">
                <b className="text-lg">{s.label}</b>
                <span className="text-soft">{s.now}</span>
              </Link>
            </li>
          ))}
        </ul>
      </div>
    );
  }

  return (
    <div className="max-w-[760px]">
      <Link href="/app/settings" className="link mb-2 inline-flex min-h-11 items-center">Settings</Link>
      <PageHead title={section.label} />
      {section.id === "google" && <section>
        {error ? (
          <p role="status" className="mb-3 font-bold text-fix">{googleProblem(error)}</p>
        ) : sp.google === "connected" && link ? (
          <p role="status" className="mb-3 font-bold text-good">Google is connected.</p>
        ) : null}
        {link ? (
          <GoogleConnected
            email={link.googleAccountEmail}
            updated={link.lastSyncedAt ? timeAgo(link.lastSyncedAt) : null}
            error={link.lastSyncError}
            listings={link.locations.map((l) => ({ id: l.id, title: l.locationTitle, address: l.address, outletId: l.businessLocationId }))}
            outlets={outlets.map((o) => ({ id: o.id, label: `${o.brandName}, ${o.name}` }))}
          />
        ) : user.isDemo ? (
          <p className="max-w-[60ch] text-soft">
            The demo is shared, so it cannot be connected to Google. In your own account you connect Google here, once Google has approved
            API access for this app. Until then, reviews can be added from a file.
          </p>
        ) : (
          <>
            <p className="mb-4 max-w-[60ch] text-soft">
              Google must approve API access for this app first. Until then, you can <a href="/app/settings?s=import" className="link">add reviews from a file</a>.
            </p>
            {/* A full page load, because this leaves for Google. */}
            <a href="/api/google/oauth/start" className="btn btn-ink">Connect Google</a>
          </>
        )}
      </section>}

      {section.id === "brands" && <section>
        <Brands brands={brands} />
      </section>}

      {section.id === "qr" && <section>
        <Qr brands={brands} />
      </section>}

      {section.id === "import" && <section>
        <Import brandNames={brands.map((b) => b.name)} outletNames={[...new Set(outlets.map((o) => o.name))]} />
      </section>}
    </div>
  );
}
