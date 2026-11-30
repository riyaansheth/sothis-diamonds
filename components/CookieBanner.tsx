"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import type { Dictionary } from "@/lib/dictionaries/en";
import { CONSENT_KEY, setConsent } from "@/lib/analytics";
import { useStored } from "@/lib/useStored";

type Choice = "all" | "necessary" | null;
const REOPEN = "sothis:cookie-settings";

/** Cookie consent. "Accept" turns on Google Analytics and Ads cookies (Consent Mode); the footer link reopens it. */
export function CookieBanner({ t, policyHref }: { t: Dictionary["cookies"]; policyHref: string }) {
  // "unknown" on the server so the banner doesn't flash before the saved choice is read.
  const [choice, save] = useStored<Choice | "unknown">(CONSENT_KEY, null, "unknown");
  const [reopened, setReopened] = useState(false);
  useEffect(() => {
    const open = () => setReopened(true);
    window.addEventListener(REOPEN, open);
    return () => window.removeEventListener(REOPEN, open);
  }, []);
  const decide = (c: "all" | "necessary") => {
    save(c);
    setConsent(c === "all");
    setReopened(false);
  };

  if (choice !== null && !reopened) return null;
  return (
    <div role="region" aria-label={t.policy} className="fixed inset-x-4 bottom-4 z-50 mx-auto flex max-w-3xl flex-col gap-4 rounded-sm bg-ivory-deep p-5 text-sm ring-1 ring-line sm:flex-row sm:items-center">
      <p className="flex-1 text-platinum-2">
        {t.text}{" "}
        <Link href={policyHref} className="text-ink underline underline-offset-4">{t.policy}</Link>
      </p>
      <div className="flex gap-2">
        <button type="button" onClick={() => decide("necessary")} className="btn btn-secondary min-h-10">{t.decline}</button>
        <button type="button" onClick={() => decide("all")} className="btn btn-primary min-h-10">{t.accept}</button>
      </div>
    </div>
  );
}

/** Footer link that reopens the cookie choice, so consent can be withdrawn as easily as given. */
export function CookieSettings({ label, className }: { label: string; className?: string }) {
  return <button type="button" onClick={() => window.dispatchEvent(new Event(REOPEN))} className={className}>{label}</button>;
}
