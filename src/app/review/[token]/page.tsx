import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { brandForToken } from "@/lib/guestForm";
import { consentText } from "@/lib/guests";
import { GuestForm } from "./GuestForm";

type Props = { params: Promise<{ token: string }>; searchParams: Promise<{ outlet?: string }> };

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const brand = await brandForToken((await params).token);
  return { title: { absolute: brand ? `How was ${brand.name}?` : "Link not found" } };
}

export default async function ReviewPage({ params, searchParams }: Props) {
  const { token } = await params;
  const brand = await brandForToken(token);
  if (!brand || brand.outlets.length === 0) notFound();
  const { outlet } = await searchParams;
  return (
    <GuestForm
      token={token}
      brand={brand.name}
      logoSrc={brand.logoSrc}
      outlets={brand.outlets.map(({ id, name }) => ({ id, name }))}
      startOutlet={brand.outlets.find((o) => o.id === outlet)?.id ?? (brand.outlets.length === 1 ? brand.outlets[0].id : "")}
      consent={consentText(brand.name)}
    />
  );
}
