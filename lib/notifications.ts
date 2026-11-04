import type { SupabaseClient } from "@supabase/supabase-js";
import { toNotificationLocale, type NotificationLocale } from "@/lib/notifications-i18n";
import { createSupabaseAdminClient } from "@/lib/supabase/admin";

export type NotificationInsert = {
  userId: string;
  companyId?: string | null;
  type: string;
  title: string;
  body: string;
  href?: string | null;
};

export async function createNotification(
  supabase: SupabaseClient,
  notification: NotificationInsert
) {
  const { error } = await supabase.from("notifications").insert({
    user_id: notification.userId,
    company_id: notification.companyId ?? null,
    type: notification.type,
    title: notification.title,
    body: notification.body,
    href: notification.href ?? null
  });

  if (error) {
    console.error("Failed to create notification", error);
  }
}

export async function createPlatformAdminNotifications(
  supabase: SupabaseClient,
  notification: Omit<NotificationInsert, "userId">
) {
  const { data: admins, error } = await supabase
    .from("profiles")
    .select("id")
    .in("role", ["platform_admin", "super_admin"]);

  if (error) {
    console.error("Failed to load platform admins for notification", error);
    return;
  }

  await Promise.all(
    (admins ?? []).map((admin) =>
      createNotification(supabase, {
        ...notification,
        userId: admin.id
      })
    )
  );
}

/** The language of the account with this email, for emails sent before anyone is signed in (sign-in link, password reset). Dutch when unknown. */
export async function getLocaleForEmail(email: string): Promise<NotificationLocale> {
  try {
    const admin = createSupabaseAdminClient();
    const { data } = await admin
      .from("profiles")
      .select("locale")
      .ilike("email", email.trim())
      .limit(1)
      .maybeSingle<{ locale: string | null }>();
    return toNotificationLocale(data?.locale);
  } catch {
    return "nl";
  }
}

/** The language a user chose (`profiles.locale`), used to write their notification and email text. */
export async function getProfileLocale(supabase: SupabaseClient, userId: string): Promise<NotificationLocale> {
  const { data } = await supabase
    .from("profiles")
    .select("locale")
    .eq("id", userId)
    .maybeSingle<{ locale: string | null }>();

  return toNotificationLocale(data?.locale);
}

export async function getUnreadNotificationCount(
  supabase: SupabaseClient,
  userId: string
) {
  const { count, error } = await supabase
    .from("notifications")
    .select("id", { count: "exact", head: true })
    .eq("user_id", userId)
    .is("read_at", null);

  if (error) {
    console.error("Failed to count unread notifications", error);
    return 0;
  }

  return count ?? 0;
}
