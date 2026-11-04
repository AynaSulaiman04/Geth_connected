import { NextResponse } from "next/server";
import { authenticateMobileRequest } from "@/lib/api/authenticate-mobile-request";
import { applyReleaseMode, getCompanyCardCategories } from "@/lib/company-card-categories";

/**
 * GET /api/mobile/v1/company-card-categories
 * Auth: `Authorization: Bearer <supabase access token>`
 *
 * Tells the "give a card" flow (`mobile/lib/features/recognition/presentation/give_card_screen.dart`)
 * which of the 5 card categories (Communication/Creativity/Competence/Collegiality/Open) the
 * caller's company has enabled and released (Superadmin switches plus the company's release mode),
 * so cards from a disabled or not-yet-released category never appear in the list.
 */
export async function GET(request: Request) {
  const auth = await authenticateMobileRequest(request);
  if (!auth.ok) {
    return NextResponse.json({ ok: false, error: auth.error }, { status: auth.status });
  }

  const { data: profile, error: profileError } = await auth.supabase
    .from("profiles")
    .select("company_id, programme_started_at")
    .eq("id", auth.user.id)
    .maybeSingle<{ company_id: string | null; programme_started_at: string | null }>();

  if (profileError || !profile?.company_id) {
    return NextResponse.json({ ok: false, error: "Your profile is missing company information." }, { status: 400 });
  }

  const enabled = await getCompanyCardCategories(auth.supabase, profile.company_id);
  const { data: company } = await auth.supabase
    .from("companies")
    .select("card_release_mode")
    .eq("id", profile.company_id)
    .maybeSingle<{ card_release_mode: string | null }>();

  // "All at once" companies get every enabled category; "monthly" companies get one more C each programme month.
  const categories = applyReleaseMode(enabled, company?.card_release_mode ?? null, profile.programme_started_at);
  return NextResponse.json({ ok: true, categories });
}
