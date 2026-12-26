"use client";

import { useState, type FormEvent } from "react";
import { addBrand, addOutlet, deleteBrand, removeOutlet, updateBrand, updateOutlet } from "@/app/actions/settings";
import { ownerLogoImgSrc } from "@/lib/blobLogoRef";
import type { Brand, Outlet } from "@/lib/workspace";
import { ConfirmButton, Note, useAction, type Result } from "./shared";

const submit = (action: () => void) => (e: FormEvent) => {
  e.preventDefault();
  action();
};

function OutletForm({ outlet, onRemoved }: { outlet: Outlet; onRemoved: (r: Result) => void }) {
  const [name, setName] = useState(outlet.name);
  const [url, setUrl] = useState(outlet.googleReviewUrl ?? "");
  const { busy, run, note } = useAction();
  return (
    <li className="border-t border-line">
      <details className="fold">
      <summary className="font-bold">{outlet.name}</summary>
      <form onSubmit={submit(() => run(() => updateOutlet(outlet.id, { name, googleReviewUrl: url })))} className="grid gap-3 sm:grid-cols-[1fr_1.6fr]">
        <div>
          <label className="label" htmlFor={`name-${outlet.id}`}>Outlet name</label>
          <input id={`name-${outlet.id}`} className="field" value={name} maxLength={80} onChange={(e) => setName(e.target.value)} />
        </div>
        <div>
          <label className="label" htmlFor={`url-${outlet.id}`}>Google review link</label>
          <input id={`url-${outlet.id}`} className="field" value={url} inputMode="url" placeholder="https://g.page/…" onChange={(e) => setUrl(e.target.value)} />
        </div>
        <div className="flex flex-wrap gap-2 sm:col-span-2">
          <button className="btn btn-line" disabled={busy}>Save outlet</button>
          <ConfirmButton
            label="Remove outlet"
            warning={`Remove ${outlet.name}? An outlet with reviews cannot be removed.`}
            yes="Yes, remove"
            busy={busy}
            onYes={() => run(() => removeOutlet(outlet.id), onRemoved)}
          />
        </div>
      </form>
      <div className="pb-4"><Note note={note} /></div>
      </details>
    </li>
  );
}

function Logo({ brand }: { brand: Brand }) {
  const { busy, run, note } = useAction();
  const src = ownerLogoImgSrc(brand.logoUrl);
  const upload = (file: File) =>
    run(async () => {
      const form = new FormData();
      form.set("file", file);
      const res = await fetch("/api/owner/upload/logo", { method: "POST", body: form });
      const body = (await res.json().catch(() => ({}))) as { data?: { logoUrl: string }; error?: string };
      if (!res.ok || !body.data) return { ok: false, message: body.error ?? "The logo could not be uploaded." };
      return updateBrand(brand.id, { logoUrl: body.data.logoUrl });
    });
  return (
    <div>
      <div className="flex flex-wrap items-end gap-4">
        {/* eslint-disable-next-line @next/next/no-img-element */}
        {src && <img src={src} alt={`${brand.name} logo`} className="h-16 w-16 rounded-[10px] border border-line object-contain" />}
        <div className="min-w-0 flex-1">
          <label className="label" htmlFor={`logo-${brand.id}`}>Logo (PNG, JPG, WebP or GIF, up to 2 MB)</label>
          <input
            id={`logo-${brand.id}`}
            type="file"
            accept="image/png,image/jpeg,image/webp,image/gif"
            disabled={busy}
            className="field file:mr-3 file:font-bold"
            onChange={(e) => {
              const file = e.target.files?.[0];
              if (file) upload(file);
              e.target.value = "";
            }}
          />
        </div>
        {src && (
          <button type="button" className="btn btn-line" disabled={busy} onClick={() => run(() => updateBrand(brand.id, { logoUrl: null }))}>
            Remove logo
          </button>
        )}
      </div>
      <Note note={busy ? { ok: true, message: "Uploading…" } : note} />
    </div>
  );
}

function BrandBlock({ brand, onGone }: { brand: Brand; onGone: (r: Result) => void }) {
  const [name, setName] = useState(brand.name);
  const [outlet, setOutlet] = useState("");
  const [confirm, setConfirm] = useState("");
  const rename = useAction();
  const add = useAction();
  const auto = useAction();
  const remove = useAction();
  const [removed, setRemoved] = useState<Result | null>(null);

  return (
    <details className="fold border-b border-line">
      <summary>
        <span className="flex-1 text-lg font-extrabold">{brand.name}</span>
        <span className="text-sm text-soft">{brand.outlets.length} {brand.outlets.length === 1 ? "outlet" : "outlets"}</span>
      </summary>

      <div className="grid gap-7 pb-7 pt-2">
        <div>
          <ul>{brand.outlets.map((o) => <OutletForm key={o.id} outlet={o} onRemoved={setRemoved} />)}</ul>
          <Note note={removed} />
          <form
            className="border-t border-line pt-4"
            onSubmit={submit(() => {
              setRemoved(null);
              add.run(() => addOutlet(brand.id, outlet), () => setOutlet(""));
            })}
          >
            <label className="label" htmlFor={`new-outlet-${brand.id}`}>New outlet name</label>
            <div className="flex gap-2">
              <input id={`new-outlet-${brand.id}`} className="field" value={outlet} maxLength={80} onChange={(e) => setOutlet(e.target.value)} />
              <button className="btn btn-line shrink-0" disabled={add.busy}>Add outlet</button>
            </div>
            <Note note={add.note} />
          </form>
        </div>

        <div>
          <label className="flex min-h-11 items-center gap-3 font-bold">
            <input
              type="checkbox"
              role="switch"
              className="h-6 w-6 shrink-0 accent-ink"
              checked={brand.autoReplyGood}
              disabled={auto.busy}
              onChange={(e) => {
                const on = e.target.checked;
                auto.run(() => updateBrand(brand.id, { autoReplyGood: on }));
              }}
            />
            Answer happy reviews automatically
          </label>
          <p className="text-sm text-soft">Only 4 and 5 stars with no complaint.</p>
          <Note note={auto.note} />
        </div>

        <details className="fold border-y border-line">
          <summary className="font-bold">Name, logo and delete</summary>
          <div className="grid gap-7 pb-6 pt-2">
        <form onSubmit={submit(() => rename.run(() => updateBrand(brand.id, { name })))}>
          <label className="label" htmlFor={`brand-${brand.id}`}>Brand name</label>
          <div className="flex gap-2">
            <input id={`brand-${brand.id}`} className="field" value={name} maxLength={80} onChange={(e) => setName(e.target.value)} />
            <button className="btn btn-line" disabled={rename.busy}>Rename</button>
          </div>
          <Note note={rename.note} />
        </form>

        <Logo brand={brand} />
        <form className="border-t border-line pt-5" onSubmit={submit(() => remove.run(() => deleteBrand(brand.id, confirm), onGone))}>
          <h3 className="text-lg">Delete this brand</h3>
          <p className="mb-2 text-soft">This removes its outlets, guests and reviews from this app. It cannot be undone.</p>
          <label className="label" htmlFor={`delete-${brand.id}`}>Type “{brand.name}” to confirm</label>
          <div className="flex flex-wrap gap-2">
            <input id={`delete-${brand.id}`} className="field max-w-sm" value={confirm} autoComplete="off" onChange={(e) => setConfirm(e.target.value)} />
            <button className="btn btn-red" disabled={remove.busy || confirm.trim() !== brand.name}>Delete brand</button>
          </div>
          <Note note={remove.note} />
        </form>
          </div>
        </details>
      </div>
    </details>
  );
}

export function Brands({ brands }: { brands: Brand[] }) {
  const [name, setName] = useState("");
  const [outlets, setOutlets] = useState("");
  const [gone, setGone] = useState<Result | null>(null);
  const add = useAction();
  return (
    <>
      {brands.length > 0 && <div className="border-t border-line">{brands.map((b) => <BrandBlock key={b.id} brand={b} onGone={setGone} />)}</div>}
      <Note note={gone} />
      <details className="fold" open={brands.length === 0}>
      <summary className="text-lg font-extrabold">Add a brand</summary>
      <form
        className="pb-6 pt-2"
        onSubmit={submit(() => {
          setGone(null);
          add.run(() => addBrand(name, outlets.split("\n")), () => { setName(""); setOutlets(""); });
        })}
      >
        <div className="grid gap-3">
          <div>
            <label className="label" htmlFor="new-brand">New brand name</label>
            <input id="new-brand" className="field" value={name} maxLength={80} onChange={(e) => setName(e.target.value)} />
          </div>
          <div>
            <label className="label" htmlFor="new-brand-outlets">Its outlets, one per line</label>
            <textarea id="new-brand-outlets" className="field" rows={3} value={outlets} onChange={(e) => setOutlets(e.target.value)} />
          </div>
          <div><button className="btn btn-ink" disabled={add.busy}>{add.busy ? "Adding…" : "Add brand"}</button></div>
        </div>
        <Note note={add.note} />
      </form>
      </details>
    </>
  );
}
