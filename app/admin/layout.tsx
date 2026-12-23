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
        {/* A bright working palette for the admin, instead of the site's obsidian one. */}
        <style>{`:is(h1, h2, summary, a, button) { text-transform: none; }
html { color-scheme: light; background-image: none;
  --color-ivory: #f6f4f0; --color-ivory-deep: #ffffff; --color-ink: #1d1518; --color-platinum-2: #5e5853;
  --color-platinum: #b9b2a8; --color-line: #e3dcd1; --color-burgundy: #511f2a; --color-burgundy-2: #6b2a38; }`}</style>
        {children}
      </body>
    </html>
  );
}
