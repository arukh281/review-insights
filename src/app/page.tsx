import { redirect } from "next/navigation";
import { prisma } from "@/lib/prisma";
import { getUser } from "@/lib/workspace";
import { MarkedText, Stars } from "@/components/ui";

const ERRORS: Record<string, string> = {
  demo_off: "The demo is not switched on right now.",
  access_denied: "Google sign-in was cancelled.",
  misconfigured: "Sign-in is not set up on this server yet.",
  session_required_for_gbp: "Sign in first, then connect Google.",
};

export default async function Landing({ searchParams }: { searchParams: Promise<{ error?: string }> }) {
  if (await getUser()) redirect("/app");
  const { error } = await searchParams;
  const demo = process.env.DEMO_MODE === "1" && (await prisma.user.count({ where: { isDemo: true } })) > 0;

  return (
    <main className="grid min-h-dvh lg:grid-cols-[1.15fr_1fr]">
      <section className="flex flex-col bg-yellow px-6 py-8 sm:px-12 lg:px-16 lg:py-12">
        <p className="text-2xl font-black tracking-[-0.04em]">GuestWhat</p>
        <div className="my-auto py-12">
          <p className="mb-5 flex items-center gap-3 font-bold"><Stars value={3} size={24} /> An example review</p>
          <p className="max-w-[16ch] text-[clamp(2.1rem,1.2rem+3.8vw,4rem)] font-black leading-[1.22] tracking-[-0.035em]">
            “<MarkedText
              text="Best pizza in ages, but my order was wrong. Still, I’d go back."
              topics={[{ quote: "order was wrong", kind: "complaint" }]}
            />”
          </p>
        </div>
      </section>
      <section className="flex flex-col justify-center px-6 py-14 sm:px-12 lg:px-16">
        <h1 className="h-page max-w-[14ch]">See what to fix first at every outlet</h1>
        <p className="mt-4 max-w-[44ch] text-lg text-soft">
          GuestWhat reads your reviews, finds the complaints hiding behind good ratings, and drafts the replies.
        </p>
        {error && <p role="alert" className="mt-6 rounded-[10px] bg-fix-wash px-4 py-3 font-bold text-fix">{ERRORS[error] ?? "Sign-in did not work. Please try again."}</p>}
        <div className="mt-9 flex flex-wrap gap-3">
          {/* A plain link: this address leaves the app for Google. */}
          {/* eslint-disable-next-line @next/next/no-html-link-for-pages */}
          <a href="/api/auth/google/start" className="btn btn-ink">Sign in with Google</a>
          {demo && (
            <form action="/api/demo/start" method="post"><button className="btn btn-line">Look around the demo</button></form>
          )}
        </div>
        <p className="mt-10 text-sm text-soft">Here to leave a review? Scan the QR code on your bill or table.</p>
      </section>
    </main>
  );
}
