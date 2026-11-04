"use server";

import { createSupabaseAdminClient } from "@/lib/supabase/admin";
import { getLocaleForEmail } from "@/lib/notifications";
import { buildAuthCallbackEmailLink } from "@/lib/auth/build-auth-callback-link";
import { getAuthCallbackUrl } from "@/lib/app-url";
import { InviteEmailError, getSmtpUserMessage, sendPasswordResetEmail } from "@/lib/mail/nodemailer";
import type { ActionResult } from "@/lib/actions/types";

/**
 * Sends a Supabase recovery-link email for the given address via the admin API, delivered
 * through the app's own SMTP. The recovery link itself (verified in `app/auth/verify`) is what
 * proves ownership of the mailbox — this function only issues the email.
 *
 * Public — no auth required to call (that's the point: it's the "forgot password" entry point).
 */
export async function requestPasswordResetEmail(email: string): Promise<ActionResult> {
  const normalized = email.trim().toLowerCase();

  if (!normalized) {
    return { ok: false as const, error: "Enter your work email first." };
  }

  try {
    const admin = createSupabaseAdminClient();
    const redirectTo = getAuthCallbackUrl("/reset-password");

    const { data, error } = await admin.auth.admin.generateLink({
      type: "recovery",
      email: normalized,
      options: { redirectTo }
    });

    if (error) {
      // Don't let a "no account with that email" error reach the public forgot-password caller
      // as a distinguishable response — that would let anyone enumerate which work emails have
      // GETH accounts. Report success (no email actually goes out) exactly as if it had sent.
      if (error.message?.toLowerCase().includes("not found")) {
        return { ok: true as const };
      }
      throw error;
    }

    const resetLink = buildAuthCallbackEmailLink(data.properties ?? {}, redirectTo, "recovery");

    await sendPasswordResetEmail({
      to: normalized,
      resetLink,
      locale: await getLocaleForEmail(normalized)
    });

    return { ok: true as const };
  } catch (error) {
    if (error instanceof InviteEmailError) {
      return { ok: false as const, error: getSmtpUserMessage(error) };
    }

    const authMessage =
      error && typeof error === "object" && "message" in error && typeof error.message === "string"
        ? error.message
        : null;

    return {
      ok: false as const,
      error: authMessage ?? "We could not send that reset email. Check your email and SMTP settings."
    };
  }
}
