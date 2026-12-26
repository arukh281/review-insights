"use client";

import { useEffect, useState } from "react";
import QRCode from "qrcode";
import { guestLink } from "@/app/actions/settings";
import type { Brand } from "@/lib/workspace";
import { ConfirmButton, Note, useAction } from "./shared";

const slug = (s: string) => s.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "") || "outlet";

export function Qr({ brands }: { brands: Brand[] }) {
  const [brandPick, setBrandPick] = useState("");
  const [outletPick, setOutletPick] = useState("");
  const brand = brands.find((b) => b.id === brandPick) ?? brands[0];
  const outlet = brand?.outlets.find((o) => o.id === outletPick) ?? brand?.outlets[0];
  const [links, setLinks] = useState<Record<string, string>>({});
  const [code, setCode] = useState<{ url: string; png: string } | null>(null);
  const { busy, run, note, setNote } = useAction();
  const brandId = brand?.id;
  const token = brandId ? links[brandId] : undefined;

  useEffect(() => {
    if (!brandId || token) return;
    let stale = false;
    guestLink(brandId)
      .then((r) => {
        if (stale) return;
        if (r.ok) setLinks((l) => ({ ...l, [brandId]: r.token }));
        else setNote({ ok: false, message: r.message });
      })
      .catch(() => !stale && setNote({ ok: false, message: "The link could not be loaded. Refresh the page." }));
    return () => { stale = true; };
  }, [brandId, token, setNote]);

  const path = token && outlet ? `/review/${token}?outlet=${outlet.id}` : null;

  useEffect(() => {
    if (!path) return;
    let stale = false;
    const url = `${window.location.origin}${path}`;
    QRCode.toDataURL(url, { width: 1024, margin: 2 })
      .then((png) => !stale && setCode({ url, png }))
      .catch(() => !stale && setNote({ ok: false, message: "The QR code could not be drawn." }));
    return () => { stale = true; };
  }, [path, setNote]);

  if (!brand) return <p className="text-soft">Add a brand first, then its QR code appears here.</p>;
  const shown = path && code?.url.endsWith(path) ? code : null;

  return (
    <>
      <div className="grid gap-3 sm:grid-cols-2">
        <div>
          <label className="label" htmlFor="qr-brand">Brand</label>
          <select id="qr-brand" className="field" value={brand.id} onChange={(e) => { setBrandPick(e.target.value); setNote(null); }}>
            {brands.map((b) => <option key={b.id} value={b.id}>{b.name}</option>)}
          </select>
        </div>
        <div>
          <label className="label" htmlFor="qr-outlet">Outlet</label>
          <select id="qr-outlet" className="field" value={outlet?.id ?? ""} onChange={(e) => { setOutletPick(e.target.value); setNote(null); }}>
            {brand.outlets.map((o) => <option key={o.id} value={o.id}>{o.name}</option>)}
          </select>
        </div>
      </div>

      {!outlet ? (
        <p className="mt-4 text-soft">This brand has no outlets yet.</p>
      ) : !shown ? (
        <p className="mt-4 text-soft">Making the QR code…</p>
      ) : (
        <div className="mt-5 flex flex-wrap items-start gap-6">
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src={shown.png} alt={`QR code for ${brand.name}, ${outlet.name}`} width={208} height={208} className="rounded-[12px] border border-line" />
          <div className="min-w-0 flex-1 basis-64">
            <p className="font-bold">{brand.name}, {outlet.name}</p>
            <div className="mt-4 flex flex-wrap gap-2">
              <a className="btn btn-ink" href={shown.png} download={`qr-${slug(brand.name)}-${slug(outlet.name)}.png`}>Download QR</a>
              <button
                type="button"
                className="btn btn-line"
                onClick={() =>
                  run(async () => {
                    try {
                      await navigator.clipboard.writeText(shown.url);
                      return { ok: true, message: "Link copied." };
                    } catch {
                      return { ok: false, message: "Copy did not work here. Open the guest form and copy the address there." };
                    }
                  })
                }
              >
                Copy link
              </button>
            </div>
            <details className="fold mt-2">
              <summary className="font-bold">More</summary>
              <div className="flex flex-wrap gap-2">
              <a className="btn btn-line" href={shown.url} target="_blank" rel="noreferrer">Open the guest form</a>
              <ConfirmButton
                label="Make a new link"
                warning={`Printed QR codes for every ${brand.name} outlet will stop working.`}
                yes="Yes, make a new link"
                busy={busy}
                onYes={() =>
                  run(async () => {
                    const r = await guestLink(brand.id, true);
                    if (!r.ok) return r;
                    setLinks((l) => ({ ...l, [brand.id]: r.token }));
                    return { ok: true, message: "New link made. Print the new QR codes." };
                  })
                }
              />
              </div>
            </details>
          </div>
        </div>
      )}
      <Note note={note} />
    </>
  );
}
