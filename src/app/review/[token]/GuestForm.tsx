"use client";

import { useRef, useState, type FormEvent } from "react";
import { submitGuestReview, type GuestResult } from "@/app/actions/guest";

const WORDS = ["", "Bad", "Not great", "It was okay", "Good", "Loved it"];
const STAR = "M12 2.2l2.95 6.3 6.85.85-5.05 4.7 1.35 6.8L12 17.5l-6.1 3.35 1.35-6.8L2.2 9.35l6.85-.85z";

type Props = {
  token: string; brand: string; logoSrc: string | null; outlets: { id: string; name: string }[]; startOutlet: string; consent: string;
};

export function GuestForm({ token, brand, logoSrc, outlets, startOutlet, consent }: Props) {
  const [outletId, setOutletId] = useState(startOutlet);
  const [rating, setRating] = useState(0);
  const [text, setText] = useState("");
  const [name, setName] = useState("");
  const [phone, setPhone] = useState("");
  const [agree, setAgree] = useState(false);
  const [busy, setBusy] = useState(false);
  const [problem, setProblem] = useState<Extract<GuestResult, { ok: false }> | null>(null);
  const [done, setDone] = useState<Extract<GuestResult, { ok: true }> | null>(null);
  const [copied, setCopied] = useState<"no" | "yes" | "failed">("no");
  const errorRef = useRef<HTMLParagraphElement>(null);

  async function send(e: FormEvent) {
    e.preventDefault();
    setBusy(true);
    setProblem(null);
    const result = await submitGuestReview({ token, outletId, rating, text, name, phone, consent: agree }).catch(
      (): GuestResult => ({ ok: false, message: "No connection. Your review is still here, so please try again." })
    );
    setBusy(false);
    if (result.ok) { setDone(result); window.scrollTo({ top: 0 }); }
    else { setProblem(result); requestAnimationFrame(() => errorRef.current?.focus()); }
  }
  async function copy() {
    try { await navigator.clipboard.writeText(text); setCopied("yes"); } catch { setCopied("failed"); }
  }

  const head = (
    <div className="flex items-center gap-3">
      {logoSrc && (
        /* eslint-disable-next-line @next/next/no-img-element */
        <img src={logoSrc} alt="" className="h-11 w-11 rounded-[10px] bg-white object-cover" />
      )}
      <p className="font-bold">{brand}{outletId && <span className="font-medium">, {outlets.find((o) => o.id === outletId)?.name}</span>}</p>
    </div>
  );

  if (done) {
    return (
      <main className="min-h-dvh bg-yellow">
        <div className="mx-auto max-w-[520px] px-5 py-8">
          {head}
          <h1 className="mt-10 text-[2.6rem] font-black leading-none tracking-[-0.04em]">Thank you{name.trim() ? `, ${name.trim()}` : ""}</h1>
          <p className="mt-4 text-lg">{done.visits > 1 ? `This is visit number ${done.visits} we have from you. ` : ""}The team will read this.</p>
          {done.googleReviewUrl && (
            <div className="mt-8 rounded-[16px] bg-white p-6">
              <h2 className="text-xl">Would you share it on Google too?</h2>
              {text.trim() ? (
                <>
                  <p className="mt-2">Copy your words, then paste them on the Google page.</p>
                  <p className="mt-4 rounded-[10px] bg-wash p-4">{text}</p>
                  <button type="button" onClick={copy} className="btn btn-line mt-4 w-full">{copied === "yes" ? "Copied" : "Copy my words"}</button>
                  {copied === "failed" && <p role="alert" className="mt-2 text-sm">Your phone blocked copying. Press and hold the text above to copy it.</p>}
                </>
              ) : (
                <p className="mt-2">It helps other people find us.</p>
              )}
              <a href={done.googleReviewUrl} target="_blank" rel="noopener noreferrer" className="btn btn-ink mt-3 w-full">Open Google</a>
              <p className="mt-4 text-sm text-soft">Google keeps one review per person for each place. If you have reviewed us before, posting again changes your old review.</p>
            </div>
          )}
        </div>
      </main>
    );
  }

  return (
    <main className="min-h-dvh bg-yellow">
      <form onSubmit={send} noValidate className="mx-auto max-w-[520px] px-5 pb-10 pt-8">
        {head}
        <h1 className="mt-8 text-[2.6rem] font-black leading-none tracking-[-0.04em]">How was it?</h1>
        <fieldset className="mt-6">
          <legend className="sr-only">Your rating</legend>
          <div className="flex items-center justify-between">
            {[1, 2, 3, 4, 5].map((n) => (
              <label key={n} className="cursor-pointer rounded-[10px] p-1 has-focus-visible:outline-3 has-focus-visible:outline-ink">
                <input type="radio" name="rating" value={n} checked={rating === n} onChange={() => setRating(n)} className="sr-only" />
                <span className="sr-only">{n} {n === 1 ? "star" : "stars"}, {WORDS[n]}</span>
                <svg viewBox="0 0 24 24" className="h-[min(15vw,64px)] w-[min(15vw,64px)]" aria-hidden>
                  <path d={STAR} fill={n <= rating ? "#17130e" : "#fff"} stroke="#17130e" strokeWidth="1.3" strokeLinejoin="round" />
                </svg>
              </label>
            ))}
          </div>
          <p className="mt-1 h-6 text-center font-bold" aria-hidden>{WORDS[rating]}</p>
        </fieldset>

        <div className="mt-4 grid gap-5 rounded-[16px] bg-white p-5 sm:p-6">
          {outlets.length > 1 && !startOutlet && (
            <label><span className="label">Which outlet?</span>
              <select className="field" value={outletId} onChange={(e) => setOutletId(e.target.value)}>
                <option value="">Choose one</option>
                {outlets.map((o) => <option key={o.id} value={o.id}>{o.name}</option>)}
              </select>
            </label>
          )}
          <label><span className="label">What stood out?</span>
            <textarea className="field min-h-28 resize-y" maxLength={2000} value={text} onChange={(e) => setText(e.target.value)} placeholder="The food, the service, your order" />
          </label>
          <div className="grid gap-5 border-t border-line pt-5">
            <p className="text-sm text-soft">Want offers from {brand}? Leave your number. This part is up to you.</p>
            <label><span className="label">First name</span>
              <input className="field" autoComplete="given-name" maxLength={60} value={name} onChange={(e) => setName(e.target.value)} />
            </label>
            <label><span className="label">Phone number</span>
              <input className="field" type="tel" inputMode="tel" autoComplete="tel" maxLength={20} value={phone} aria-invalid={problem?.field === "phone"} onChange={(e) => setPhone(e.target.value)} />
            </label>
            {phone.trim() && (
              <label className="flex items-start gap-3">
                <input type="checkbox" className="mt-0.5 h-6 w-6 shrink-0 accent-ink" checked={agree} onChange={(e) => setAgree(e.target.checked)} />
                <span className="text-sm">{consent}</span>
              </label>
            )}
          </div>
          {problem && <p ref={errorRef} tabIndex={-1} role="alert" className="rounded-[10px] bg-fix-wash px-4 py-3 font-bold text-fix">{problem.message}</p>}
          <button className="btn btn-ink min-h-13 text-lg" disabled={busy}>{busy ? "Sending" : "Send"}</button>
        </div>
      </form>
    </main>
  );
}
