import type { SupabaseClient, User } from "@supabase/supabase-js";
import { revalidateTag } from "next/cache";
import { getEmployeeAiSignalsCacheTag } from "@/lib/ai/employee-recognition-signals";
import { getCardBySlug, normalizeCategoryKey, resolveCardSlug } from "@/lib/cards";
import { createNotification } from "@/lib/notifications";
import {
  approvalRequestedCopy,
  claimSentCopy,
  localizedCardTitle,
  receivedCopy,
  sentCopy,
  toNotificationLocale,
  type NotificationLocale
} from "@/lib/notifications-i18n";
import { hasSmtpConfig, sendRecognitionReceivedEmail } from "@/lib/mail/nodemailer";
import { createSupabaseAdminClient } from "@/lib/supabase/admin";
import { getAppUrl } from "@/lib/stripe/server";

/** Roles that can give and receive recognition cards. Managers take part like any other teammate. */
const RECOGNITION_ROLES = ["employee", "manager"];

function recognitionHome(role: string) {
  return role === "manager" ? "/manager" : "/employee";
}

function recognitionCards(role: string) {
  return role === "manager" ? "/manager/my-cards" : "/employee/cards";
}
import type { ActionResult } from "@/lib/actions/types";

/**
 * Core claim/give recognition logic, shared by the web Server Action
 * (`app/actions/claimRecognition.ts`) and the mobile API
 * (`app/api/mobile/v1/recognitions/*`). Callers are responsible for resolving `user` from
 * whatever auth transport they use (cookies for web, a bearer token for mobile) and for passing a
 * `supabase` client that carries that user's identity, so the RLS-scoped queries/inserts below are
 * correctly scoped. Do not duplicate this logic elsewhere — extend it here instead.
 */

export type ClaimRecognitionInput = {
  cardSlug: string;
  giverUserId: string;
  personalNote?: string;
  claimOrigin?: "qr_scan" | "direct_link" | "card_library" | "manual_entry";
};

export type ClaimRecognitionSuccess = { cardTitle: string; mode: "supabase" };

export type GiveRecognitionInput = {
  cardSlug: string;
  receiverUserId: string;
  personalNote?: string;
  claimOrigin?: "card_library" | "direct_link" | "manual_entry";
  /** Created once per "send" tap in the app. A repeat with the same key returns the first result. */
  idempotencyKey?: string;
  /** Open card only: the quality the giver writes instead of a fixed card title. */
  customTitle?: string;
  /** Open card only: the sentence the giver writes instead of the card's sentence. */
  customSentence?: string;
};

export type GiveRecognitionSuccess = {
  cardTitle: string;
  receiverName: string;
  mode: "supabase";
  acknowledgementPending?: boolean;
};

/** Employee self-serve claim of a physical card they received in person. See `claimRecognition` for the full contract. */
export async function claimRecognitionCore(
  supabase: SupabaseClient,
  user: User,
  input: ClaimRecognitionInput
): Promise<ActionResult<ClaimRecognitionSuccess>> {
  const resolvedCardSlug = resolveCardSlug(input.cardSlug);

  try {
    const { data: receiverProfile, error: receiverProfileError } = await supabase
      .from("profiles")
      .select("id, company_id, team_id, role, first_name, last_name, email, locale")
      .eq("id", user.id)
      .maybeSingle<{
        id: string;
        company_id: string | null;
        team_id: string | null;
        role: string;
        first_name: string | null;
        last_name: string | null;
        email: string | null;
        locale: string | null;
      }>();

    if (receiverProfileError || !receiverProfile?.company_id) {
      return { ok: false as const, error: "Your profile is missing company information.", code: "PROFILE_MISSING" as const };
    }

    if (!RECOGNITION_ROLES.includes(receiverProfile.role)) {
      return {
        ok: false as const,
        error: "Only employees and managers can claim recognition cards.",
        code: "EMPLOYEE_ONLY" as const
      };
    }

    const giverUserId = input.giverUserId?.trim();
    if (!giverUserId) {
      return {
        ok: false as const,
        error: "Choose who gave you this card.",
        code: "GIVER_REQUIRED" as const
      };
    }

    if (giverUserId === user.id) {
      return { ok: false as const, error: "Choose a teammate, not yourself.", code: "SELF_GIVER" as const };
    }

    const { data: giverProfile, error: giverError } = await supabase
      .from("profiles")
      .select("id, role, company_id, status, first_name, last_name, email, locale")
      .eq("id", giverUserId)
      .maybeSingle<{
        id: string;
        role: string;
        company_id: string | null;
        status: string;
        first_name: string | null;
        last_name: string | null;
        email: string | null;
        locale: string | null;
      }>();

    if (
      giverError ||
      !giverProfile ||
      !RECOGNITION_ROLES.includes(giverProfile.role) ||
      giverProfile.status !== "active" ||
      giverProfile.company_id !== receiverProfile.company_id
    ) {
      return {
        ok: false as const,
        error: "Choose an active teammate from your company as the giver.",
        code: "GIVER_NOT_FOUND" as const
      };
    }

    const giverName = `${giverProfile.first_name ?? ""} ${giverProfile.last_name ?? ""}`.trim() || giverProfile.email || "the giver";
    const claimerName = `${receiverProfile.first_name ?? ""} ${receiverProfile.last_name ?? ""}`.trim() || receiverProfile.email || "A teammate";
    // A manager is named with their role ("Manager Rob"), so the giver can tell who is asking for approval.
    const claimerLabel = receiverProfile.role === "manager" ? `Manager ${claimerName}` : claimerName;

    const { data: cardRecord, error: cardError } = await supabase
      .from("card_library")
      .select("id, title, title_nl")
      .eq("qr_slug", resolvedCardSlug)
      .eq("active", true)
      .maybeSingle<{ id: string; title: string; title_nl: string | null }>();

    if (cardError || !cardRecord) {
      return { ok: false as const, error: "Card not found.", code: "CARD_NOT_FOUND" as const };
    }

    const claimOrigin = input.claimOrigin ?? "direct_link";
    const { data: insertedRecognition, error: insertError } = await supabase
      .from("recognition_events")
      .insert({
        company_id: receiverProfile.company_id,
        team_id: receiverProfile.team_id,
        card_id: cardRecord.id,
        receiver_user_id: user.id,
        giver_user_id: giverUserId,
        giver_name: giverName,
        giver_email: giverProfile.email,
        personal_note: input.personalNote?.trim() || null,
        claim_origin: claimOrigin,
        originated_digitally: ["qr_scan", "direct_link", "card_library", "manual_entry"].includes(claimOrigin),
        claimed_at: new Date().toISOString(),
        status: "pending_verification"
      })
      .select("id")
      .single<{ id: string }>();

    if (insertError) {
      console.warn("claimRecognition insert failed:", insertError.message);
      return { ok: false as const, error: "We couldn't save this recognition yet. Please try again.", code: "INSERT_FAILED" as const };
    }

    if (insertedRecognition) {
      const admin = createSupabaseAdminClient();
      const claimerLocale = toNotificationLocale(receiverProfile.locale);
      const giverLocale = toNotificationLocale(giverProfile.locale);
      const claimCard = localizedCardTitle(cardRecord, claimerLocale);
      const giverCard = localizedCardTitle(cardRecord, giverLocale);

      const claimed = claimSentCopy(claimerLocale, claimCard, giverName);
      await createNotification(admin, {
        userId: user.id,
        companyId: receiverProfile.company_id,
        type: "recognition_received",
        title: claimed.title,
        body: claimed.body,
        href: recognitionHome(receiverProfile.role)
      });

      const approval = approvalRequestedCopy(giverLocale, giverCard, claimerLabel);
      await createNotification(admin, {
        userId: giverUserId,
        companyId: receiverProfile.company_id,
        type: "recognition_verification_requested",
        title: approval.title,
        body: approval.body,
        href: `/recognitions/${insertedRecognition.id}/verify`
      });
    }

    revalidateTag(getEmployeeAiSignalsCacheTag(user.id), "max");

    return { ok: true as const, cardTitle: cardRecord.title, mode: "supabase" as const };
  } catch {
    return { ok: false as const, error: "Something went wrong while claiming this recognition.", code: "UNKNOWN" as const };
  }
}

/** Employee sends a card digitally to a named colleague in the same company. See `giveRecognition` for the full contract. */
/** The result of an earlier give with the same idempotency key, if this sender already sent it. */
async function findPreviousGive(
  supabase: SupabaseClient,
  giverUserId: string,
  idempotencyKey: string
): Promise<GiveRecognitionSuccess | null> {
  const { data: row } = await supabase
    .from("recognition_events")
    .select("status, receiver_user_id, custom_title, card:card_library(title)")
    .eq("giver_user_id", giverUserId)
    .eq("idempotency_key", idempotencyKey)
    .maybeSingle<{
      status: string;
      receiver_user_id: string | null;
      custom_title: string | null;
      card: { title: string } | { title: string }[] | null;
    }>();

  if (!row) return null;

  const card = Array.isArray(row.card) ? row.card[0] : row.card;
  const { data: receiver } = row.receiver_user_id
    ? await supabase
        .from("profiles")
        .select("first_name, last_name, email")
        .eq("id", row.receiver_user_id)
        .maybeSingle<{ first_name: string | null; last_name: string | null; email: string | null }>()
    : { data: null };

  const receiverName = receiver
    ? `${receiver.first_name ?? ""} ${receiver.last_name ?? ""}`.trim() || receiver.email || "your teammate"
    : "a former teammate";

  return {
    cardTitle: row.custom_title ?? card?.title ?? "",
    receiverName,
    mode: "supabase",
    acknowledgementPending: row.status === "pending_acknowledgement"
  };
}

export async function giveRecognitionCore(
  supabase: SupabaseClient,
  user: User,
  input: GiveRecognitionInput
): Promise<ActionResult<GiveRecognitionSuccess>> {
  const resolvedCardSlug = resolveCardSlug(input.cardSlug);
  const receiverUserId = input.receiverUserId.trim();

  if (!receiverUserId) {
    return { ok: false as const, error: "Choose who should receive this card.", code: "RECEIVER_REQUIRED" as const };
  }

  try {
    const { data: giverProfile, error: giverProfileError } = await supabase
      .from("profiles")
      .select("id, company_id, first_name, last_name, email, role, locale")
      .eq("id", user.id)
      .maybeSingle<{
        id: string;
        company_id: string | null;
        first_name: string | null;
        last_name: string | null;
        email: string | null;
        role: string;
        locale: string | null;
      }>();

    if (giverProfileError || !giverProfile?.company_id) {
      return { ok: false as const, error: "Your profile is missing company information.", code: "PROFILE_MISSING" as const };
    }

    if (!RECOGNITION_ROLES.includes(giverProfile.role)) {
      return {
        ok: false as const,
        error: "Only employees and managers can give recognition cards.",
        code: "EMPLOYEE_ONLY" as const
      };
    }

    // A retry of a send that already went through (timeout, double tap) returns that result instead of a second card.
    const idempotencyKey = input.idempotencyKey?.trim() || null;
    if (idempotencyKey) {
      const previous = await findPreviousGive(supabase, user.id, idempotencyKey);
      if (previous) return { ok: true as const, ...previous };
    }

    if (receiverUserId === user.id) {
      return { ok: false as const, error: "Choose a teammate, not yourself.", code: "SELF_RECEIVER" as const };
    }

    const { data: receiverProfile, error: receiverProfileError } = await supabase
      .from("profiles")
      .select("id, company_id, team_id, first_name, last_name, email, role, locale")
      .eq("id", receiverUserId)
      .eq("company_id", giverProfile.company_id)
      .eq("status", "active")
      .in("role", RECOGNITION_ROLES)
      .maybeSingle<{
        id: string;
        company_id: string | null;
        team_id: string | null;
        first_name: string | null;
        last_name: string | null;
        email: string | null;
        role: string;
        locale: string | null;
      }>();

    if (receiverProfileError || !receiverProfile) {
      return { ok: false as const, error: "We could not find that employee in your company.", code: "RECEIVER_NOT_FOUND" as const };
    }

    const { data: cardRecord, error: cardError } = await supabase
      .from("card_library")
      .select("id, title, title_nl, category")
      .eq("qr_slug", resolvedCardSlug)
      .eq("active", true)
      .maybeSingle<{ id: string; title: string; title_nl: string | null; category: string }>();

    if (cardError || !cardRecord) {
      return { ok: false as const, error: "Card not found.", code: "CARD_NOT_FOUND" as const };
    }

    // The Open card has no fixed quality: the giver writes the quality and the sentence.
    const isOpenCard = normalizeCategoryKey(cardRecord.category) === "Open Category";
    const customTitle = isOpenCard ? input.customTitle?.trim() || null : null;
    const customSentence = isOpenCard ? input.customSentence?.trim() || null : null;
    if (isOpenCard && (!customTitle || !customSentence)) {
      return {
        ok: false as const,
        error: "Write the quality and the sentence for this Open card.",
        code: "OPEN_CARD_FIELDS_REQUIRED" as const
      };
    }

    const giverName = `${giverProfile.first_name ?? ""} ${giverProfile.last_name ?? ""}`.trim() || giverProfile.email || "A teammate";
    const receiverName = `${receiverProfile.first_name ?? ""} ${receiverProfile.last_name ?? ""}`.trim() || receiverProfile.email || "your teammate";
    const claimOrigin = input.claimOrigin ?? "card_library";
    // Managers have no acknowledge screen, so a card given to a manager counts immediately.
    let acknowledgementPending = receiverProfile.role !== "manager";

    let { data: insertedRecognition, error: insertError } = await supabase
      .from("recognition_events")
      .insert({
        company_id: giverProfile.company_id,
        team_id: receiverProfile.team_id,
        card_id: cardRecord.id,
        receiver_user_id: receiverProfile.id,
        giver_user_id: user.id,
        giver_name: giverName,
        giver_email: giverProfile.email,
        personal_note: input.personalNote?.trim() || null,
        claim_origin: claimOrigin,
        originated_digitally: true,
        claimed_at: new Date().toISOString(),
        idempotency_key: idempotencyKey,
        custom_title: customTitle,
        custom_sentence: customSentence,
        ...(acknowledgementPending ? { status: "pending_acknowledgement" } : {})
      })
      .select("id")
      .single<{ id: string }>();

    if (insertError && /pending_acknowledgement|recognition_status|invalid input value/i.test(insertError.message)) {
      acknowledgementPending = false;
      const retry = await supabase
        .from("recognition_events")
        .insert({
          company_id: giverProfile.company_id,
          team_id: receiverProfile.team_id,
          card_id: cardRecord.id,
          receiver_user_id: receiverProfile.id,
          giver_user_id: user.id,
          giver_name: giverName,
          giver_email: giverProfile.email,
          personal_note: input.personalNote?.trim() || null,
          claim_origin: claimOrigin,
          originated_digitally: true,
          claimed_at: new Date().toISOString(),
          idempotency_key: idempotencyKey,
          custom_title: customTitle,
          custom_sentence: customSentence,
          status: "claimed"
        })
        .select("id")
        .single<{ id: string }>();
      insertedRecognition = retry.data;
      insertError = retry.error;
    }

    if (insertError) {
      console.warn("giveRecognition insert failed:", insertError.message);
      return { ok: false as const, error: "We couldn't send this recognition yet. Please try again.", code: "INSERT_FAILED" as const };
    }

    if (insertedRecognition) {
      const admin = createSupabaseAdminClient();
      const receiverLocale = toNotificationLocale(receiverProfile.locale);
      const giverLocale = toNotificationLocale(giverProfile.locale);
      // The Open card is named by the giver's own words; every other card uses its library title.
      const cardLabel = (locale: NotificationLocale) => customTitle ?? localizedCardTitle(cardRecord, locale);

      const received = receivedCopy(receiverLocale, cardLabel(receiverLocale), giverName, acknowledgementPending);
      await createNotification(admin, {
        userId: receiverProfile.id,
        companyId: giverProfile.company_id,
        type: "recognition_received",
        title: received.title,
        body: received.body,
        href: recognitionHome(receiverProfile.role)
      });

      const sent = sentCopy(giverLocale, cardLabel(giverLocale), receiverName, acknowledgementPending);
      await createNotification(admin, {
        userId: user.id,
        companyId: giverProfile.company_id,
        type: "recognition_sent",
        title: sent.title,
        body: sent.body,
        href: recognitionCards(giverProfile.role)
      });

      if (receiverProfile.email && hasSmtpConfig()) {
        try {
          await sendRecognitionReceivedEmail({
            to: receiverProfile.email,
            giverName,
            cardTitle: cardLabel(receiverLocale),
            personalNote: input.personalNote,
            // Goes through /open-app so the button opens the mobile app when it is installed.
            dashboardUrl: `${getAppUrl()}/${receiverLocale}/open-app?to=${encodeURIComponent(recognitionHome(receiverProfile.role))}`,
            acknowledgementPending,
            locale: receiverLocale
          });
        } catch (error) {
          console.warn("Recognition received email failed:", error instanceof Error ? error.message : error);
        }
      }
    }

    revalidateTag(getEmployeeAiSignalsCacheTag(receiverProfile.id), "max");

    return { ok: true as const, cardTitle: customTitle ?? cardRecord.title, receiverName, mode: "supabase" as const, acknowledgementPending };
  } catch {
    return { ok: false as const, error: "Something went wrong while giving this recognition.", code: "UNKNOWN" as const };
  }
}
