import { redirect } from "next/navigation";
import { getTranslations } from "next-intl/server";
import { DashboardShell } from "@/components/DashboardShell";
import { AdminSiteContentForm } from "@/components/AdminSiteContentForm";
import { buildHomeCmsDefaults } from "@/lib/build-home-cms-defaults";
import { getAllSiteContentForNamespace } from "@/lib/site-content";
import { getUnreadNotificationCount } from "@/lib/notifications";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import { SegmentedLocaleTabs } from "@/components/admin/SegmentedLocaleTabs";
import { Alert } from "@/components/ui/Alert";
import { Panel } from "@/components/ui/Panel";

function hasSupabaseServerConfig() {
  return Boolean(process.env.NEXT_PUBLIC_SUPABASE_URL && process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY);
}

export default async function AdminSiteContentPage({ params }: { params: Promise<{ locale: string }> }) {
  const { locale } = await params;
  const t = await getTranslations({ locale, namespace: "adminPages" });
  const tc = await getTranslations({ locale, namespace: "common" });
  const landingEn = await getTranslations({ locale: "en", namespace: "landingV2" });
  const landingNl = await getTranslations({ locale: "nl", namespace: "landingV2" });

  if (!hasSupabaseServerConfig()) {
    return (
      <DashboardShell role="admin" title={t("siteContentTitle")} subtitle={t("siteContentSubtitle")} user={{ name: tc("platformAdminName"), initials: "GA", team: tc("platformTeam") }}>
        <Panel>
          <Alert tone="info">{t("siteContentDemoCopy")}</Alert>
        </Panel>
      </DashboardShell>
    );
  }

  const supabase = await createSupabaseServerClient();
  const {
    data: { user }
  } = await supabase.auth.getUser();

  if (!user) {
    redirect(`/${locale}/login?next=/${locale}/admin/site-content`);
  }

  const { data: profile } = await supabase
    .from("profiles")
    .select("first_name, last_name, role")
    .eq("id", user.id)
    .maybeSingle<{ first_name: string | null; last_name: string | null; role: string | null }>();

  if (!profile || (profile.role !== "platform_admin" && profile.role !== "super_admin")) {
    redirect(`/${locale}/admin`);
  }

  const rows = await getAllSiteContentForNamespace("home");
  const overridesEn = Object.fromEntries(rows.filter((row) => row.locale === "en").map((row) => [row.key, row.value]));
  const overridesNl = Object.fromEntries(rows.filter((row) => row.locale === "nl").map((row) => [row.key, row.value]));

  const defaultsEn = buildHomeCmsDefaults("en", landingEn);
  const defaultsNl = buildHomeCmsDefaults("nl", landingNl);

  const unreadNotifications = await getUnreadNotificationCount(supabase, user.id);
  const name = `${profile.first_name ?? ""} ${profile.last_name ?? ""}`.trim() || tc("platformAdminName");

  return (
    <DashboardShell
      role="admin"
      title={t("siteContentTitle")}
      subtitle={t("siteContentSubtitle")}
      user={{
        name,
        initials: `${profile.first_name?.[0] ?? ""}${profile.last_name?.[0] ?? ""}`.toUpperCase() || "GA",
        team: tc("platformTeam")
      }}
      unreadNotifications={unreadNotifications}
    >
      <Panel title={t("siteContentHeroTitle")} description={t("siteContentHeroCopy")}>
        <SegmentedLocaleTabs
          en={<AdminSiteContentForm locale="en" defaults={defaultsEn} overrides={overridesEn} />}
          nl={<AdminSiteContentForm locale="nl" defaults={defaultsNl} overrides={overridesNl} />}
        />
      </Panel>
    </DashboardShell>
  );
}
