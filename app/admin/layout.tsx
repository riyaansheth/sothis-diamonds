import type { Metadata } from "next";
import { Manrope } from "next/font/google";
import "../globals.css";

// The admin area has its own root layout: no site header, footer, analytics or cookie banner.
const manrope = Manrope({ subsets: ["latin"], variable: "--font-manrope", display: "swap" });

export const metadata: Metadata = { title: "Sothis admin", robots: { index: false, follow: false } };

export default function AdminLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en" className={manrope.variable}>
      <body className="min-h-screen bg-ivory font-sans text-ink antialiased">
        {/* The site title-cases headings, links and buttons; here that would mangle names and email addresses. */}
        <style>{`:is(h1, h2, summary, a, button) { text-transform: none; }`}</style>
        {children}
      </body>
    </html>
  );
}
