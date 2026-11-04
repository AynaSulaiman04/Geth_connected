import Link from "next/link";
import { getTranslations } from "next-intl/server";
import { OpenAppRedirect } from "@/components/OpenAppRedirect";
import { localizePublicHref } from "@/lib/navigation/public-nav";

/**
 * Landing page for "Open dashboard" links in emails. It opens the GETH Connected app through its
 * custom scheme; if the app is not installed (or the browser blocks the jump), the visitor gets a
 * button that opens the web dashboard instead.
 */
const APP_SCHEME_URL = "gethconnected://home";

export default async function OpenAppPage({
  params,
  searchParams
}: {
  params: Promise<{ locale: string }>;
  searchParams: Promise<{ to?: string }>;
}) {
  const { locale } = await params;
  const { to } = await searchParams;
  const t = await getTranslations({ locale, namespace: "openApp" });

  // Only site-relative destinations are allowed, so the page can't be used to send people elsewhere.
  const webPath = to && to.startsWith("/") && !to.startsWith("//") ? to : "/employee";
  const dashboardHref = localizePublicHref(webPath, locale);

  return (
    <main className="lp-open-app">
      <div className="lp-wrap">
        <h1>{t("title")}</h1>
        <p>{t("copy")}</p>
        <p>
          <a className="lp-btn lp-btn-primary" href={APP_SCHEME_URL}>
            {t("openApp")}
          </a>
        </p>
        <p>
          <Link className="lp-link" href={dashboardHref}>
            {t("openWeb")}
          </Link>
        </p>
      </div>
      {/* Try the app right away; the buttons above remain for when the browser blocks the jump. */}
      <OpenAppRedirect url={APP_SCHEME_URL} />
    </main>
  );
}
