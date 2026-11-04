import type { User } from "@supabase/supabase-js";
import { revalidatePath, revalidateTag } from "next/cache";
import { getEmployeeAiSignalsCacheTag } from "@/lib/ai/employee-recognition-signals";
import { createNotification, getProfileLocale } from "@/lib/notifications";
import {
  acknowledgedCopy,
  localizedCardTitle,
  rejectedCopy,
  verifiedCopy,
  type NotificationLocale
} from "@/lib/notifications-i18n";
import { createSupabaseAdminClient } from "@/lib/supabase/admin";
import type { ActionOutcome } from "@/lib/actions/types";

type CardTitles = { title: string; title_nl: string | null };

function cardName(card: CardTitles | null | undefined, locale: NotificationLocale) {
  return card ? localizedCardTitle(card, locale) : "GETH";
}

/**
 * Core approve/acknowledge logic, shared by the web Server Action
 * (`app/actions/recognitionVerification.ts`) and the mobile API
 * (`app/api/mobile/v1/recognitions/[id]/approve|acknowledge`). Callers resolve `user` from
 * whatever auth transport they use (cookies for web, a bearer token for mobile); the ownership
 * check below (`giver_user_id`/`receiver_user_id` must match `user.id`) is done in application
 * code against the admin client, not via RLS, so it's identical regardless of transport.
 */

/** The named giver approves a recognition claimed against them. See `approveRecognitionVerification` for the full contract. */
export async function approveRecognitionVerificationCore(user: User, recognitionId: string): Promise<ActionOutcome> {
  const cleanRecognitionId = recognitionId.trim();

  if (!cleanRecognitionId) {
    return { ok: false, message: "Missing recognition to approve." };
  }

  const admin = createSupabaseAdminClient();
  const { data: recognition, error: recognitionError } = await admin
    .from("recognition_events")
    .select("id, company_id, receiver_user_id, giver_user_id, status, card:card_library(title, title_nl)")
    .eq("id", cleanRecognitionId)
    .maybeSingle<{
      id: string;
      company_id: string | null;
      receiver_user_id: string;
      giver_user_id: string | null;
      status: string;
      card: CardTitles | CardTitles[] | null;
    }>();

  if (recognitionError || !recognition) {
    return { ok: false, message: "Recognition not found." };
  }

  if (recognition.giver_user_id !== user.id) {
    return { ok: false, message: "Only the selected giver can approve this recognition." };
  }

  if (recognition.status === "approved") {
    return { ok: true, message: "This recognition is already approved." };
  }

  const { error: updateError } = await admin
    .from("recognition_events")
    .update({ status: "approved" })
    .eq("id", cleanRecognitionId)
    .eq("giver_user_id", user.id);

  if (updateError) {
    return { ok: false, message: "Could not approve this recognition yet. Please try again." };
  }

  const card = Array.isArray(recognition.card) ? recognition.card[0] : recognition.card;
  const receiverLocale = await getProfileLocale(admin, recognition.receiver_user_id);
  const verified = verifiedCopy(receiverLocale, cardName(card, receiverLocale));
  await createNotification(admin, {
    userId: recognition.receiver_user_id,
    companyId: recognition.company_id,
    type: "recognition_verified",
    title: verified.title,
    body: verified.body,
    href: "/employee/notifications"
  });

  revalidatePath("/employee");
  revalidatePath("/employee/cards");
  revalidatePath("/employee/notifications");
  revalidateTag(getEmployeeAiSignalsCacheTag(recognition.receiver_user_id), "max");

  return { ok: true, message: "Recognition approved. Thank you for verifying it." };
}

/** The named giver rejects a recognition claimed against them. See `rejectRecognitionVerification` for the full contract. */
export async function rejectRecognitionVerificationCore(user: User, recognitionId: string): Promise<ActionOutcome> {
  const cleanRecognitionId = recognitionId.trim();

  if (!cleanRecognitionId) {
    return { ok: false, message: "Missing recognition to reject." };
  }

  const admin = createSupabaseAdminClient();
  const { data: recognition, error: recognitionError } = await admin
    .from("recognition_events")
    .select("id, company_id, receiver_user_id, giver_user_id, status, card:card_library(title, title_nl)")
    .eq("id", cleanRecognitionId)
    .maybeSingle<{
      id: string;
      company_id: string | null;
      receiver_user_id: string;
      giver_user_id: string | null;
      status: string;
      card: CardTitles | CardTitles[] | null;
    }>();

  if (recognitionError || !recognition) {
    return { ok: false, message: "Recognition not found." };
  }

  if (recognition.giver_user_id !== user.id) {
    return { ok: false, message: "Only the selected giver can reject this recognition." };
  }

  if (recognition.status === "approved" || recognition.status === "rejected") {
    return { ok: true, message: "This recognition has already been resolved." };
  }

  const { error: updateError } = await admin
    .from("recognition_events")
    .update({ status: "rejected" })
    .eq("id", cleanRecognitionId)
    .eq("giver_user_id", user.id);

  if (updateError) {
    return { ok: false, message: "Could not reject this recognition yet. Please try again." };
  }

  const card = Array.isArray(recognition.card) ? recognition.card[0] : recognition.card;
  const receiverLocale = await getProfileLocale(admin, recognition.receiver_user_id);
  const rejected = rejectedCopy(receiverLocale, cardName(card, receiverLocale));
  await createNotification(admin, {
    userId: recognition.receiver_user_id,
    companyId: recognition.company_id,
    type: "recognition_rejected",
    title: rejected.title,
    body: rejected.body,
    href: "/employee"
  });

  revalidatePath("/employee");
  revalidatePath("/employee/cards");
  revalidatePath("/employee/notifications");
  revalidateTag(getEmployeeAiSignalsCacheTag(recognition.receiver_user_id), "max");

  return { ok: true, message: "Recognition rejected." };
}

/** The receiver acknowledges a card given to them digitally. See `acknowledgeReceivedRecognition` for the full contract. */
export async function acknowledgeReceivedRecognitionCore(user: User, recognitionId: string): Promise<ActionOutcome> {
  const cleanRecognitionId = recognitionId.trim();

  if (!cleanRecognitionId) {
    return { ok: false, message: "Missing recognition to acknowledge." };
  }

  const admin = createSupabaseAdminClient();
  const { data: recognition, error: recognitionError } = await admin
    .from("recognition_events")
    .select("id, company_id, receiver_user_id, giver_user_id, status, card:card_library(title, title_nl)")
    .eq("id", cleanRecognitionId)
    .maybeSingle<{
      id: string;
      company_id: string | null;
      receiver_user_id: string;
      giver_user_id: string | null;
      status: string;
      card: CardTitles | CardTitles[] | null;
    }>();

  if (recognitionError || !recognition) {
    return { ok: false, message: "Recognition not found." };
  }

  if (recognition.receiver_user_id !== user.id) {
    return { ok: false, message: "Only the receiver can acknowledge this recognition." };
  }

  if (recognition.status === "approved") {
    return { ok: true, message: "This recognition is already acknowledged." };
  }

  const { error: updateError } = await admin
    .from("recognition_events")
    .update({ status: "approved" })
    .eq("id", cleanRecognitionId)
    .eq("receiver_user_id", user.id);

  if (updateError) {
    return { ok: false, message: "Could not acknowledge this recognition yet. Please try again." };
  }

  const card = Array.isArray(recognition.card) ? recognition.card[0] : recognition.card;

  if (recognition.giver_user_id) {
    const giverLocale = await getProfileLocale(admin, recognition.giver_user_id);
    const acknowledged = acknowledgedCopy(giverLocale, cardName(card, giverLocale));
    await createNotification(admin, {
      userId: recognition.giver_user_id,
      companyId: recognition.company_id,
      type: "recognition_acknowledged",
      title: acknowledged.title,
      body: acknowledged.body,
      href: "/employee/cards"
    });
  }

  revalidatePath("/employee");
  revalidatePath("/employee/cards");
  revalidatePath("/employee/notifications");
  revalidateTag(getEmployeeAiSignalsCacheTag(user.id), "max");

  return { ok: true, message: "Recognition acknowledged. It is now verified on both dashboards." };
}
