import { NextResponse } from "next/server";
import { authenticateMobileRequest } from "@/lib/api/authenticate-mobile-request";

/**
 * GET /api/mobile/v1/company-settings
 * Auth: `Authorization: Bearer <supabase access token>`
 *
 * Returns how the caller's company releases its card deck: `all` (every card at once) or
 * `monthly` (one C per month). Superadmin sets this per company on `admin/companies/[companyId]`.
 * The app uses it to decide whether the "each month one C is introduced" overview is shown.
 */
export async function GET(request: Request) {
  const auth = await authenticateMobileRequest(request);
  if (!auth.ok) {
    return NextResponse.json({ ok: false, error: auth.error }, { status: auth.status });
  }

  const { data: profile, error: profileError } = await auth.supabase
    .from("profiles")
    .select("company_id")
    .eq("id", auth.user.id)
    .maybeSingle<{ company_id: string | null }>();

  if (profileError || !profile?.company_id) {
    return NextResponse.json({ ok: false, error: "Your profile is missing company information." }, { status: 400 });
  }

  const { data: company, error: companyError } = await auth.supabase
    .from("companies")
    .select("card_release_mode")
    .eq("id", profile.company_id)
    .maybeSingle<{ card_release_mode: string | null }>();

  if (companyError) {
    return NextResponse.json({ ok: false, error: "Could not load company settings." }, { status: 500 });
  }

  const cardReleaseMode = company?.card_release_mode === "all" ? "all" : "monthly";
  return NextResponse.json({ ok: true, cardReleaseMode });
}
