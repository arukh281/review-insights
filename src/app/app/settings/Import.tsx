"use client";

import { useState } from "react";
import { importReviews } from "@/app/actions/settings";
import { Note, useAction } from "./shared";

const TEMPLATE = [
  "rating,review,date,name,brand,outlet",
  '5,"Great food and quick service.",2026-12-20,Asha,,',
  '2,"My order was wrong and it came late.",21/12/2026,,,',
].join("\r\n");

export function Import({ brandNames, outletNames }: { brandNames: string[]; outletNames: string[] }) {
  const [file, setFile] = useState<File | null>(null);
  const [brand, setBrand] = useState("");
  const [outlet, setOutlet] = useState("");
  const [problems, setProblems] = useState<string[]>([]);
  const { busy, run, note, setNote } = useAction();

  return (
    <form
      onSubmit={(e) => {
        e.preventDefault();
        setProblems([]);
        if (!file) return setNote({ ok: false, message: "Choose a file first." });
        if (file.size > 5_000_000) return setNote({ ok: false, message: "The file is too big. Split it into files under 5 MB." });
        run(async () => {
          const result = await importReviews(await file.text(), { brand: brand.trim(), outlet: outlet.trim() });
          setProblems(result.problems ?? []);
          return result;
        });
      }}
    >
      <p className="mb-4 text-soft">A CSV file with rating, review and date.</p>
      <div className="grid gap-3 sm:grid-cols-2">
        <div className="sm:col-span-2">
          <label className="label" htmlFor="csv-file">CSV file</label>
          <input id="csv-file" type="file" accept=".csv,text/csv" className="field file:mr-3 file:font-bold" onChange={(e) => { setFile(e.target.files?.[0] ?? null); setNote(null); setProblems([]); }} />
        </div>
        <details className="fold sm:col-span-2">
          <summary className="font-bold">My file has no brand or outlet column</summary>
          <div className="grid gap-3 pb-3 sm:grid-cols-2">
        <div>
          <label className="label" htmlFor="csv-brand">Brand</label>
          <input id="csv-brand" className="field" list="brand-names" value={brand} maxLength={80} onChange={(e) => setBrand(e.target.value)} />
          <datalist id="brand-names">{brandNames.map((n) => <option key={n} value={n} />)}</datalist>
        </div>
        <div>
          <label className="label" htmlFor="csv-outlet">Outlet</label>
          <input id="csv-outlet" className="field" list="outlet-names" value={outlet} maxLength={80} onChange={(e) => setOutlet(e.target.value)} />
          <datalist id="outlet-names">{outletNames.map((n) => <option key={n} value={n} />)}</datalist>
        </div>
          </div>
        </details>
      </div>
      <div className="mt-4 flex flex-wrap items-center gap-x-5 gap-y-2">
        <button className="btn btn-ink" disabled={busy}>{busy ? "Adding reviews…" : "Add reviews"}</button>
        <a className="link inline-flex min-h-11 items-center" download="guestwhat-reviews.csv" href={`data:text/csv;charset=utf-8,${encodeURIComponent(TEMPLATE)}`}>
          Download a template
        </a>
      </div>
      <Note note={note} />
      {problems.length > 0 && (
        <ul aria-label="Lines with problems" className="mt-2 list-disc pl-5 text-fix">
          {problems.map((p) => <li key={p}>{p}</li>)}
        </ul>
      )}
    </form>
  );
}
