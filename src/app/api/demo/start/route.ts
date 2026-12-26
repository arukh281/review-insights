import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { attachOwnerSessionCookie, sealOwnerSession } from "@/lib/ownerSession";

/** Signs the visitor in to the shared example account. Off unless DEMO_MODE=1. */
export async function POST(req: NextRequest) {
  const user = process.env.DEMO_MODE === "1" ? await prisma.user.findFirst({ where: { isDemo: true } }) : null;
  if (!user) return NextResponse.redirect(new URL("/?error=demo_off", req.url), 303);
  const res = NextResponse.redirect(new URL("/app", req.url), 303);
  attachOwnerSessionCookie(res, await sealOwnerSession({ userId: user.id, googleSub: user.googleSub }), req);
  return res;
}
