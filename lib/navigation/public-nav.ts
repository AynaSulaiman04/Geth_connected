export const publicNavLinks = [
  { href: "/#how-it-works", labelKey: "howItWorks" },
  { href: "/#cards", labelKey: "cards" },
  { href: "/resources", labelKey: "support" },
  { href: "/vision-mission", labelKey: "visionMission" }
] as const;

export function getLocalizedDashboardHref(locale: string) {
  return localizePublicHref("/dashboard", locale);
}

export function localizePublicHref(href: string, locale: string) {
  if (!href.startsWith("/") || href.startsWith("/api") || href.startsWith("/auth")) {
    return href;
  }

  if (href === "/") {
    return `/${locale}`;
  }

  if (href.startsWith("/#")) {
    return `/${locale}${href.slice(1)}`;
  }

  return `/${locale}${href}`;
}
