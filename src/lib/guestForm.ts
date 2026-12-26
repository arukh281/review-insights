/** The page a guest opens from the QR code. No sign-in: the token in the link is the key. */
import { prisma } from "@/lib/prisma";
import { reviewLogoImgSrc } from "@/lib/blobLogoRef";

export async function brandForToken(token: string) {
  const row = await prisma.reviewToken.findUnique({
    where: { token },
    include: { business: { include: { owner: { select: { isDemo: true } }, locations: { orderBy: [{ sortOrder: "asc" }, { name: "asc" }] } } } },
  });
  if (!row || row.revokedAt || (row.expiresAt && row.expiresAt <= new Date())) return null;
  return {
    id: row.business.id,
    ownerId: row.business.ownerId,
    isDemo: row.business.owner.isDemo,
    name: row.business.displayName,
    logoSrc: reviewLogoImgSrc(row.business.logoUrl, token),
    outlets: row.business.locations.map((l) => ({ id: l.id, name: l.name, googleReviewUrl: l.googleReviewUrl })),
  };
}
