/** Who is signed in, and which brands and outlets they own. Server only. */
import { cache } from "react";
import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { prisma } from "@/lib/prisma";
import { OWNER_SESSION_COOKIE, verifyOwnerSessionToken } from "@/lib/ownerSession";

export const getUser = cache(async () => {
  const token = (await cookies()).get(OWNER_SESSION_COOKIE)?.value;
  const session = token ? await verifyOwnerSessionToken(token) : null;
  if (!session) return null;
  return prisma.user.findUnique({
    where: { id: session.userId },
    select: { id: true, name: true, email: true, isDemo: true },
  });
});

export async function requireUser() {
  const user = await getUser();
  if (!user) redirect("/");
  return user;
}

export type Outlet = { id: string; name: string; brandId: string; brandName: string; googleReviewUrl: string | null };
export type Brand = { id: string; name: string; logoUrl: string | null; autoReplyGood: boolean; outlets: Outlet[] };

export async function brandsFor(userId: string): Promise<Brand[]> {
  const rows = await prisma.business.findMany({
    where: { ownerId: userId },
    orderBy: { createdAt: "asc" },
    include: { locations: { orderBy: [{ sortOrder: "asc" }, { name: "asc" }] } },
  });
  return rows.map((b) => ({
    id: b.id,
    name: b.displayName,
    logoUrl: b.logoUrl,
    autoReplyGood: b.autoReplyGood,
    outlets: b.locations.map((l) => ({
      id: l.id,
      name: l.name,
      brandId: b.id,
      brandName: b.displayName,
      googleReviewUrl: l.googleReviewUrl,
    })),
  }));
}

export type Workspace = {
  user: { id: string; name: string | null; email: string | null; isDemo: boolean };
  brands: Brand[];
  outlets: Outlet[];
};

export const getWorkspace = cache(async (): Promise<Workspace> => {
  const user = await requireUser();
  const brands = await brandsFor(user.id);
  return { user, brands, outlets: brands.flatMap((b) => b.outlets) };
});
