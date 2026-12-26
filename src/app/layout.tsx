import type { Metadata, Viewport } from "next";
import { Figtree } from "next/font/google";
import "./globals.css";

const figtree = Figtree({ subsets: ["latin"], variable: "--font-figtree" });

export const metadata: Metadata = {
  title: { default: "GuestWhat", template: "%s | GuestWhat" },
  description: "Reads your guest reviews and shows what to fix first at every outlet.",
  robots: { index: false },
};
export const viewport: Viewport = { themeColor: "#ffc93c" };

export default function RootLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  return (
    <html lang="en" className={figtree.variable}>
      <body>{children}</body>
    </html>
  );
}
