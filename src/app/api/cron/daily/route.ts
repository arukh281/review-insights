import { timingSafeEqual } from "crypto";
import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { resetDemo } from "@/lib/demo/seed";
import { syncOwner } from "@/lib/google/sync";
import { processOwner } from "@/lib/pipeline";
import { getWeekly } from "@/lib/weekly";

export const maxDuration = 300;
const TOTAL_MS = 280_000;

function allowed(req: NextRequest): boolean {
  const secret = process.env.CRON_SECRET;
  if (!secret || secret.length < 16) return false;
  const given = Buffer.from(req.headers.get("authorization") ?? "");
  const wanted = Buffer.from(`Bearer ${secret}`);
  return given.length === wanted.length && timingSafeEqual(given, wanted);
}

/** Every morning: bring in reviews, read them, draft replies, and make the Monday page when a week has ended. */
export async function GET(req: NextRequest) {
  if (!allowed(req)) return NextResponse.json({ error: "Not allowed" }, { status: 401 });
  const stopAt = Date.now() + TOTAL_MS;
  /** Longest-waiting owner first, so a slow day never skips the same person twice. */
  const owners = await prisma.user.findMany({
    where: { isDemo: false, businesses: { some: {} } },
    select: { id: true, googleAccountLinks: { select: { lastSyncedAt: true } } },
  });
  const waited = (o: (typeof owners)[number]) => o.googleAccountLinks[0]?.lastSyncedAt?.getTime() ?? 0;
  owners.sort((a, b) => waited(a) - waited(b));

  let done = 0;
  let failed = 0;
  for (const [i, { id }] of owners.entries()) {
    const share = Math.min(120_000, (stopAt - Date.now()) / Math.min(owners.length - i, 4));
    if (share < 5_000) break;
    try {
      const sync = await syncOwner(id, share / 2);
      await processOwner(id, share / 2);
      const day = new Date().toISOString().slice(0, 10);
      if (sync.error) {
        await prisma.alert.upsert({
          where: { dedupeKey: `sync:${id}:${day}` },
          create: { ownerId: id, kind: "sync", title: "Google sync needs a look", body: sync.error, href: "/app/settings?s=google", dedupeKey: `sync:${id}:${day}` },
          update: {},
        });
      }
      await getWeekly(id);
      done++;
    } catch (err) {
      failed++;
      console.error("Daily job failed for one owner", id, err);
    }
  }
  /** Fresh dates for the shared demo, and anything visitors typed is wiped. */
  if (process.env.DEMO_MODE === "1") await resetDemo().catch((err) => console.error("Demo reset failed", err));
  return NextResponse.json({ owners: owners.length, done, failed });
}
