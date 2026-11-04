import { NextResponse } from "next/server";
import { authenticateMobileRequest } from "@/lib/api/authenticate-mobile-request";
import { createSupabaseAdminClient } from "@/lib/supabase/admin";

/**
 * DELETE /api/mobile/v1/account
 * Auth: `Authorization: Bearer <supabase access token>`
 *
 * Permanently deletes the caller's login and profile (in-app account deletion, as App Store
 * guideline 5.1.1(v) requires). Recognitions they received stay for team statistics; the link to
 * them is cleared (see migration 043). The app signs the person out after a successful call.
 */
export async function DELETE(request: Request) {
  const auth = await authenticateMobileRequest(request);
  if (!auth.ok) {
    return NextResponse.json({ ok: false, error: auth.error }, { status: auth.status });
  }

  const admin = createSupabaseAdminClient();
  const { error } = await admin.auth.admin.deleteUser(auth.user.id);

  if (error) {
    console.error("[mobile-account] deleteUser failed", { userId: auth.user.id, message: error.message });
    return NextResponse.json({ ok: false, error: "We could not delete your account yet. Please try again." }, { status: 500 });
  }

  return NextResponse.json({ ok: true });
}
