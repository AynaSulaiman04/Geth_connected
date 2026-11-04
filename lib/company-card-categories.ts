import type { SupabaseClient } from "@supabase/supabase-js";

export type CompanyCardCategories = {
  communication: boolean;
  creativity: boolean;
  competence: boolean;
  collegiality: boolean;
  open: boolean;
};

const DEFAULT_CATEGORIES: CompanyCardCategories = {
  communication: true,
  creativity: true,
  competence: true,
  collegiality: true,
  open: true
};

/**
 * Reads the per-company on/off switches for card categories (see migration 038's
 * `companies.enabled_card_categories`), which the platform admin sets per customer on
 * `admin/companies/[companyId]`. Missing/malformed values default to enabled, so companies
 * created before this column existed behave exactly as they did before.
 */
export async function getCompanyCardCategories(supabase: SupabaseClient, companyId: string): Promise<CompanyCardCategories> {
  const { data, error } = await supabase
    .from("companies")
    .select("enabled_card_categories")
    .eq("id", companyId)
    .maybeSingle<{ enabled_card_categories: Partial<CompanyCardCategories> | null }>();

  if (error || !data?.enabled_card_categories) {
    return DEFAULT_CATEGORIES;
  }

  const flags = data.enabled_card_categories;
  return {
    communication: flags.communication ?? DEFAULT_CATEGORIES.communication,
    creativity: flags.creativity ?? DEFAULT_CATEGORIES.creativity,
    competence: flags.competence ?? DEFAULT_CATEGORIES.competence,
    collegiality: flags.collegiality ?? DEFAULT_CATEGORIES.collegiality,
    open: flags.open ?? DEFAULT_CATEGORIES.open
  };
}

/** The C that opens in each programme month under "one C per month" release. The Open card is never gated. */
const MONTHLY_ORDER: (keyof CompanyCardCategories)[] = ["communication", "creativity", "competence", "collegiality"];

/** Programme month, counted the same way as the app: month 1 on the start date, +1 on each monthly anniversary. */
export function programmeMonthOf(startedAt: string | null, now: Date = new Date()): number {
  if (!startedAt) return 1;
  const start = new Date(startedAt);
  let months = (now.getUTCFullYear() - start.getUTCFullYear()) * 12 + (now.getUTCMonth() - start.getUTCMonth());
  if (now.getUTCDate() < start.getUTCDate()) months -= 1;
  return Math.max(1, months + 1);
}

/**
 * Applies the company's card release mode on top of the per-category switches Superadmin set.
 * "all": every enabled category is open. "monthly": one more C opens each programme month
 * (Communication, Creativity, Competence, Collegiality), so from month 4 the deck is complete.
 */
export function applyReleaseMode(
  enabled: CompanyCardCategories,
  releaseMode: string | null,
  programmeStartedAt: string | null,
  now: Date = new Date()
): CompanyCardCategories {
  if (releaseMode === "all") return enabled;

  const opened = Math.min(programmeMonthOf(programmeStartedAt, now), MONTHLY_ORDER.length);
  const released = new Set(MONTHLY_ORDER.slice(0, opened));
  return {
    communication: enabled.communication && released.has("communication"),
    creativity: enabled.creativity && released.has("creativity"),
    competence: enabled.competence && released.has("competence"),
    collegiality: enabled.collegiality && released.has("collegiality"),
    open: enabled.open
  };
}
