"use client";

import { useParams } from "next/navigation";
import { site } from "@/lib/site";
import { useStored } from "@/lib/useStored";

export type Currency = "USD" | "EUR";
// Euros by default (the shop is in Antwerp and checkout charges in EUR). A saved currency only counts once
// the visitor picked it (currencySet): older saves carried the previous USD default without a choice.
type State = { currency: Currency; currencySet?: boolean; cart: number[]; wishlist: number[]; compare: number[] };
const initial: State = { currency: "EUR", cart: [], wishlist: [], compare: [] };

// ponytail: cart/wishlist/compare live in localStorage until accounts and checkout are built.
export function useStore() {
  const [saved, save] = useStored<State>("sothis-store", initial);
  const state = { ...initial, ...saved };
  if (!state.currencySet) state.currency = "EUR";
  return {
    ...state,
    setCurrency: (currency: Currency) => save({ ...state, currency, currencySet: true }),
    clearCart: () => save({ ...state, cart: [] }),
    toggle: (list: "cart" | "wishlist" | "compare", id: number) =>
      save({ ...state, [list]: state[list].includes(id) ? state[list].filter((x) => x !== id) : [...state[list], id].slice(list === "compare" ? -4 : 0) }),
  };
}

// How each language writes money: 60 930 € in French, € 60.930 in Dutch, €60,930 in English.
const NUMBER_LOCALE: Record<string, string> = { en: "en-IE", fr: "fr-BE", nl: "nl-BE", de: "de-DE", it: "it-IT", es: "es-ES" };

/** Formats a stored USD amount in the visitor's currency, the way the page's language writes it. */
export function useMoney() {
  const { currency } = useStore();
  const lang = String(useParams<{ lang?: string }>()?.lang ?? "en");
  const locale = currency === "USD" && lang === "en" ? "en-US" : (NUMBER_LOCALE[lang] ?? "en-IE");
  const format = new Intl.NumberFormat(locale, { style: "currency", currency, maximumFractionDigits: 0 });
  return (usd: number) => format.format(currency === "EUR" ? usd * site.eurPerUsd : usd);
}

export function Price({ usd }: { usd: number }) {
  return <>{useMoney()(usd)}</>;
}

export function CurrencySwitch({ label }: { label: string }) {
  const { currency, setCurrency } = useStore();
  return (
    <div role="group" aria-label={label} className="flex gap-1">
      {(["USD", "EUR"] as const).map((c) => (
        <button
          key={c}
          type="button"
          aria-pressed={currency === c}
          onClick={() => setCurrency(c)}
          className="rounded-full border border-line px-3 py-1.5 text-sm text-platinum-2 transition-colors hover:text-ink aria-pressed:border-burgundy aria-pressed:text-ink"
        >
          {c}
        </button>
      ))}
    </div>
  );
}
