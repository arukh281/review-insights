"use client";

import { createContext, useContext, useEffect, useState, type ReactNode } from "react";

const Ctx = createContext<(message: string) => void>(() => {});
export const useAnnounce = () => useContext(Ctx);

/** A message that stays on screen after the row that caused it has left the list. */
export function Announce({ children }: { children: ReactNode }) {
  const [message, setMessage] = useState("");
  useEffect(() => {
    if (!message) return;
    const timer = setTimeout(() => setMessage(""), 6000);
    return () => clearTimeout(timer);
  }, [message]);
  return (
    <Ctx.Provider value={setMessage}>
      {children}
      <div role="status" className="no-print pointer-events-none fixed inset-x-0 bottom-20 z-30 flex justify-center px-4 lg:bottom-6 lg:pl-[232px]">
        {message && (
          <div className="on-dark pointer-events-auto flex items-center gap-4 rounded-[12px] bg-ink py-1.5 pl-5 pr-2 text-white">
            <p className="font-bold">{message}</p>
            <button type="button" onClick={() => setMessage("")} className="min-h-11 shrink-0 px-3 font-bold underline underline-offset-4">
              Close
            </button>
          </div>
        )}
      </div>
    </Ctx.Provider>
  );
}
