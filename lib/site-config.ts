/**
 * Public company details shown on the marketing site. LinkedIn and KvK (Dutch Chamber of
 * Commerce) are read from env so they can be set per deployment without a code change;
 * anything left empty is simply not rendered.
 *
 * `teamdayUrl` is the external calendar that every "Plan your teamday" button opens.
 * PLACEHOLDER: the value below is not a real calendar. It is configurable in three places,
 * in this order of precedence: the Superadmin homepage field `teamdayUrl` (per locale),
 * then the env var `NEXT_PUBLIC_TEAMDAY_URL`, then this default. Replace it once the real
 * calendar link is known.
 */
export const TEAMDAY_PLACEHOLDER_URL = "https://example.com/geth-teamday-placeholder";

export const siteConfig = {
  contactEmail: "info@geth.pro",
  linkedinUrl: process.env.NEXT_PUBLIC_LINKEDIN_URL?.trim() || "https://www.linkedin.com/company/130334524/",
  kvkNumber: process.env.NEXT_PUBLIC_KVK_NUMBER?.trim() || "42181602",
  teamdayUrl: process.env.NEXT_PUBLIC_TEAMDAY_URL?.trim() || TEAMDAY_PLACEHOLDER_URL
};
