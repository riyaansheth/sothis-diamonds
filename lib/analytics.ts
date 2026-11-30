// Google tags carried over from the old site (Site Kit and the header snippet):
// - GT-55N7LCF3: the Google tag, which forwards to GA4 (G-0SWNSDKXPF) and Google Ads AW-17793710276;
// - AW-17685914039: Google Ads, whose "Sign-up" conversion the old site counted on page views of its
//   sell and checkout pages. Here it counts what it means: a valuation or message actually sent.
// Consent Mode v2: everything is denied until the visitor accepts cookies (the banner), so in the EU
// Google only receives cookieless pings before that.
export const GOOGLE = {
  tag: "GT-55N7LCF3",
  ads: "AW-17685914039",
  leadConversion: "AW-17685914039/TKRnCJmaiLkbELfDpvFB",
} as const;

export const CONSENT_KEY = "sothis-cookies";

declare global {
  interface Window {
    gtag?: (...args: unknown[]) => void;
    dataLayer?: unknown[];
  }
}

const granted = (yes: boolean) => {
  const v = yes ? "granted" : "denied";
  return { ad_storage: v, ad_user_data: v, ad_personalization: v, analytics_storage: v };
};

/** Runs before gtag.js loads: consent defaults, then the saved choice, then the tags. */
export const bootstrap = `window.dataLayer=window.dataLayer||[];function gtag(){dataLayer.push(arguments)}
gtag('consent','default',${JSON.stringify({ ...granted(false), wait_for_update: 500 })});
gtag('set','ads_data_redaction',true);gtag('set','url_passthrough',true);
try{if(JSON.parse(localStorage.getItem('${CONSENT_KEY}'))==='all')gtag('consent','update',${JSON.stringify(granted(true))})}catch(e){}
gtag('js',new Date());gtag('config','${GOOGLE.tag}');gtag('config','${GOOGLE.ads}');`;

export const setConsent = (all: boolean) => window.gtag?.("consent", "update", granted(all));

export const track = (name: string, params: Record<string, unknown> = {}) => window.gtag?.("event", name, params);

// Leads and sales are counted only on the real domain, so test-site orders and form tests never reach
// Analytics or Ads as conversions (page views from the test site still do).
const live = () => /^(www\.)?sothisdiamonds\.com$/.test(location.hostname);

/** A paid order, once per Stripe session. */
export const trackPurchase = (params: Record<string, unknown>) => live() && track("purchase", params);

/** A valuation request or contact message the server accepted. */
export function trackLead(kind: string) {
  if (!live()) return;
  track("generate_lead", { lead_type: kind });
  track("conversion", { send_to: GOOGLE.leadConversion });
}
