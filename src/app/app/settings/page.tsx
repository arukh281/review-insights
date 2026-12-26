import type { Metadata } from "next";
import type { ReactNode } from "react";
import { PageHead } from "@/components/ui";
import { timeAgo } from "@/lib/dates";
import { prisma } from "@/lib/prisma";
import { getWorkspace } from "@/lib/workspace";
import { Brands } from "./Brands";
import { GoogleConnected } from "./Google";
import { Import } from "./Import";
import { Qr } from "./Qr";

export const metadata: Metadata = { title: "Settings" };

const SECTIONS = [
  { id: "google", label: "Google" },
  { id: "brands", label: "Brands and outlets" },
  { id: "qr", label: "QR codes" },
  { id: "import", label: "Add from a file" },
];

/** Only our own sentences are shown, never the value from the address bar. */
function googleProblem(code: string): string {
  if (code === "access_denied") return "Google was not connected because access was not allowed.";
  if (code === "invalid_state" || code === "missing_code") return "The Google sign-in did not finish. Try connecting again.";
  return "Google could not be connected. Try again in a few minutes.";
}

function Section({ id, title, children }: { id: string; title: string; children: ReactNode }) {
  return (
    <section id={id} aria-labelledby={`${id}-title`} className="scroll-mt-5 border-t-2 border-ink pb-12 pt-5">
      <h2 id={`${id}-title`} className="mb-3 text-2xl">{title}</h2>
      {children}
    </section>
  );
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

  return (
    <div className="max-w-[760px]">
      <PageHead title="Settings" />
      <nav aria-label="On this page" className="-mt-3 mb-8 flex flex-wrap gap-x-6">
        {SECTIONS.map((s) => <a key={s.id} href={`#${s.id}`} className="link inline-flex min-h-11 items-center">{s.label}</a>)}
      </nav>

      <Section id="google" title="Google">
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
              Google must approve API access for this app first. Until then, you can <a href="#import" className="link">add reviews from a file</a>.
            </p>
            {/* A full page load, because this leaves for Google. */}
            <a href="/api/google/oauth/start" className="btn btn-ink">Connect Google</a>
          </>
        )}
      </Section>

      <Section id="brands" title="Brands and outlets">
        <Brands brands={brands} />
      </Section>

      <Section id="qr" title="QR codes">
        <p className="mb-4 text-soft">Guests scan the code and tell you how it was.</p>
        <Qr brands={brands} />
      </Section>

      <Section id="import" title="Add reviews from a file">
        <Import brandNames={brands.map((b) => b.name)} outletNames={[...new Set(outlets.map((o) => o.name))]} />
      </Section>
    </div>
  );
}
