import { Shell } from "@/components/Shell";
import { countReviews } from "@/lib/reviewStore";
import { requireUser } from "@/lib/workspace";

export default async function AppLayout({ children }: { children: React.ReactNode }) {
  const user = await requireUser();
  const held = await countReviews({ ownerId: user.id, both: { replyState: "held" } });
  return (
    <Shell who={user.isDemo ? "Demo account" : user.name || user.email || "Signed in"} isDemo={user.isDemo} held={held}>
      {children}
    </Shell>
  );
}
