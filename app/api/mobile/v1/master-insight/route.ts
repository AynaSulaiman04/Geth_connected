import { NextRequest, NextResponse } from "next/server";
import { getTranslations } from "next-intl/server";
import { authenticateMobileRequest } from "@/lib/api/authenticate-mobile-request";
import { buildEmployeeSignalsContext } from "@/lib/ai/build-employee-signals-context";
import { fetchEmployeeRecognitionSignals } from "@/app/actions/employeeSignals";
import { getCompanyInsightFeatures } from "@/lib/company-insight-features";
import { defaultLocale, isAppLocale } from "@/i18n/routing";

const CATEGORY_FALLBACK_KEYS: Record<string, string> = {
  Communication: "coachingFallbackCommunication",
  Communicatie: "coachingFallbackCommunication",
  Creativity: "coachingFallbackCreativity",
  Creativiteit: "coachingFallbackCreativity",
  Competence: "coachingFallbackCompetence",
  Competentie: "coachingFallbackCompetence",
  Collegiality: "coachingFallbackCollegiality",
  Collegialiteit: "coachingFallbackCollegiality",
  default: "coachingFallbackDefault"
};

/**
 * GET /api/mobile/v1/master-insight?locale=en|nl
 * Auth: `Authorization: Bearer <supabase access token>`
 *
 * Backs the Insights hub's hero "GETH AI insight" card (the Generate/Refresh button), which used
 * to silently reuse Growth Timeline's insight type/prompt/endpoint end-to-end. Generated with its
 * own `master_prompt` insight type — its own admin-editable tone guidance and its own 60s cache
 * (see lib/ai/employee-recognition-signals.ts), independent of growth-insights/hidden-patterns.
 */
export async function GET(request: NextRequest) {
  const auth = await authenticateMobileRequest(request);
  if (!auth.ok) {
    return NextResponse.json({ ok: false, error: auth.error }, { status: auth.status });
  }

  const requestedLocale = request.nextUrl.searchParams.get("locale") ?? defaultLocale;
  const locale = isAppLocale(requestedLocale) ? requestedLocale : defaultLocale;

  const { data: profile } = await auth.supabase
    .from("profiles")
    .select("company_id")
    .eq("id", auth.user.id)
    .maybeSingle<{ company_id: string | null }>();

  if (profile?.company_id) {
    const features = await getCompanyInsightFeatures(auth.supabase, profile.company_id);
    if (!features.masterInsight) {
      return NextResponse.json({ ok: false, error: "The AI insight is not enabled for your company.", code: "FEATURE_DISABLED" }, { status: 403 });
    }
  }

  const [context, t] = await Promise.all([
    buildEmployeeSignalsContext(auth.supabase, auth.user.id, locale),
    getTranslations({ locale, namespace: "employeeDashboard" })
  ]);

  // The fallback texts contain a {name} placeholder that is filled in later, so it is passed through as-is here.
  // Without a value for it the translation library falls back to the English text, even in Dutch.
  const categoryFallbacks = Object.fromEntries(
    Object.entries(CATEGORY_FALLBACK_KEYS).map(([category, key]) => [category, t(key, { name: "{name}" })])
  );

  const labels = {
    emptyTitle: t("emptySignalTitle"),
    emptyDetail: t("emptySignalDetail"),
    insightTitle: t("coachingInsightTitle"),
    fallbackInsight: t("coachingFallbackDefault", { name: "{name}" }),
    categoryFallbacks
  };

  // Two prompts from the Superadmin: the story for the Insights page, and a one-line summary for the home card.
  const [signals, summarySignals] = await Promise.all([
    fetchEmployeeRecognitionSignals(context, labels, "story_prompt"),
    fetchEmployeeRecognitionSignals(context, labels, "summary_prompt")
  ]);
  // When the AI is unavailable the summary would be the same generic title for everyone. Build a personal one
  // from this person's own most-received quality instead, so the home card is never identical across people.
  const aiSummary = summarySignals[0]?.headline?.trim() || null;
  // The Open card is not a quality of its own (the giver writes theirs), so it is skipped here.
  const topQuality = context.topQualities.find((quality) => !/^open/i.test(quality.label))?.label;
  const summary =
    aiSummary && aiSummary !== labels.insightTitle
      ? aiSummary
      : topQuality
        ? t("summaryFromQuality", { quality: topQuality })
        : null;

  return NextResponse.json({ ok: true, signals, summary });
}
