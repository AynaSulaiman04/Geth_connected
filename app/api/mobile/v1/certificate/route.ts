import { NextRequest, NextResponse } from "next/server";
import { PDFDocument, StandardFonts, rgb } from "pdf-lib";
import { authenticateMobileRequest } from "@/lib/api/authenticate-mobile-request";
import { getLocalizedCategoryDisplayName, normalizeCategoryKey } from "@/lib/cards";
import { getCompanyInsightFeatures } from "@/lib/company-insight-features";
import { defaultLocale, isAppLocale, type AppLocale } from "@/i18n/routing";

const CATEGORY_ORDER = ["Communication", "Creativity", "Competence", "Collegiality", "Open Category"];
const TOP_QUALITIES_PER_CATEGORY = 3;

type ReceivedRow = {
  card: { title: string; title_nl: string | null; category: string } | null;
};

type CertificateCopy = {
  title: string;
  subtitle: string;
  issuedFor: string;
  company: string;
  issuedOn: string;
  qualities: string;
  received: (count: number) => string;
  none: string;
  footer: string;
};

const COPY: Record<"en" | "nl", CertificateCopy> = {
  en: {
    title: "GETH® certificate",
    subtitle: "Recognised by your colleagues",
    issuedFor: "Issued to",
    company: "Company",
    issuedOn: "Issued on",
    qualities: "Top qualities per C",
    received: (count: number) => `${count} received`,
    none: "No recognitions received yet.",
    footer: "GETH® · recognition that counts"
  },
  nl: {
    title: "GETH®-certificaat",
    subtitle: "Erkend door je collega's",
    issuedFor: "Uitgereikt aan",
    company: "Bedrijf",
    issuedOn: "Datum",
    qualities: "Top kwaliteiten per C",
    received: (count: number) => `${count} ontvangen`,
    none: "Nog geen waarderingen ontvangen.",
    footer: "GETH® · waardering die telt"
  }
};

/**
 * GET /api/mobile/v1/certificate
 * Auth: `Authorization: Bearer <supabase access token>`
 *
 * Returns the caller's GETH certificate as a PDF: their name, company, the date, and their top
 * qualities per C. Premium: only available while Superadmin has switched `certificate` on for the
 * company (`companies.enabled_insight_features`).
 */
export async function GET(request: NextRequest) {
  const auth = await authenticateMobileRequest(request);
  if (!auth.ok) {
    return NextResponse.json({ ok: false, error: auth.error }, { status: auth.status });
  }

  const { data: profile, error: profileError } = await auth.supabase
    .from("profiles")
    .select("first_name, last_name, email, company_id, locale")
    .eq("id", auth.user.id)
    .maybeSingle<{ first_name: string | null; last_name: string | null; email: string | null; company_id: string | null; locale: string | null }>();

  if (profileError || !profile?.company_id) {
    return NextResponse.json({ ok: false, error: "Your profile is missing company information." }, { status: 400 });
  }

  const features = await getCompanyInsightFeatures(auth.supabase, profile.company_id);
  if (!features.certificate) {
    return NextResponse.json({ ok: false, error: "The certificate is not available for your company yet.", code: "FEATURE_DISABLED" }, { status: 403 });
  }

  const requestedLocale = profile.locale ?? defaultLocale;
  const locale: AppLocale = isAppLocale(requestedLocale) ? requestedLocale : defaultLocale;
  const copy = COPY[locale === "nl" ? "nl" : "en"];

  const [{ data: company }, { data: received }] = await Promise.all([
    auth.supabase.from("companies").select("company_name").eq("id", profile.company_id).maybeSingle<{ company_name: string }>(),
    auth.supabase
      .from("recognition_events")
      .select("card:card_library(title, title_nl, category)")
      .eq("receiver_user_id", auth.user.id)
      .returns<ReceivedRow[]>()
  ]);

  const qualitiesByCategory = groupQualities(received ?? [], locale);
  const name = `${profile.first_name ?? ""} ${profile.last_name ?? ""}`.trim() || profile.email || "";

  const bytes = await buildCertificatePdf({
    copy,
    name,
    companyName: company?.company_name ?? "",
    issuedOn: new Date().toLocaleDateString(locale === "nl" ? "nl-NL" : "en-GB", { day: "numeric", month: "long", year: "numeric" }),
    qualitiesByCategory,
    categoryLabel: (category) => getLocalizedCategoryDisplayName(category, locale)
  });

  return new NextResponse(Buffer.from(bytes), {
    status: 200,
    headers: {
      "content-type": "application/pdf",
      "content-disposition": `attachment; filename="geth-certificate.pdf"`,
      "cache-control": "no-store"
    }
  });
}

type QualityCount = { title: string; count: number };

/** Counts received cards per quality and groups them under their C, in the fixed C order. */
function groupQualities(rows: ReceivedRow[], locale: AppLocale) {
  const perCategory = new Map<string, Map<string, number>>();

  for (const row of rows) {
    const card = row.card;
    if (!card) continue;

    const category = normalizeCategoryKey(card.category);
    const title = locale === "nl" ? card.title_nl?.trim() || card.title : card.title;
    const titles = perCategory.get(category) ?? new Map<string, number>();
    titles.set(title, (titles.get(title) ?? 0) + 1);
    perCategory.set(category, titles);
  }

  return CATEGORY_ORDER.filter((category) => perCategory.has(category)).map((category) => {
    const qualities: QualityCount[] = [...perCategory.get(category)!.entries()]
      .map(([title, count]) => ({ title, count }))
      .sort((a, b) => b.count - a.count)
      .slice(0, TOP_QUALITIES_PER_CATEGORY);
    const total = [...perCategory.get(category)!.values()].reduce((sum, count) => sum + count, 0);
    return { category, total, qualities };
  });
}

async function buildCertificatePdf({
  copy,
  name,
  companyName,
  issuedOn,
  qualitiesByCategory,
  categoryLabel
}: {
  copy: CertificateCopy;
  name: string;
  companyName: string;
  issuedOn: string;
  qualitiesByCategory: { category: string; total: number; qualities: QualityCount[] }[];
  categoryLabel: (category: string) => string;
}) {
  const pdf = await PDFDocument.create();
  const page = pdf.addPage([595, 842]); // A4 portrait, in points
  const regular = await pdf.embedFont(StandardFonts.Helvetica);
  const bold = await pdf.embedFont(StandardFonts.HelveticaBold);

  const ink = rgb(0.17, 0.1, 0.18);
  const gold = rgb(0.72, 0.6, 0.34);
  const muted = rgb(0.45, 0.42, 0.46);

  page.drawRectangle({ x: 0, y: 0, width: 595, height: 842, color: rgb(0.98, 0.97, 0.94) });
  page.drawRectangle({ x: 40, y: 40, width: 515, height: 762, borderColor: gold, borderWidth: 1.5 });

  let y = 760;
  page.drawText(copy.title, { x: 70, y, size: 26, font: bold, color: ink });
  y -= 22;
  page.drawText(copy.subtitle, { x: 70, y, size: 13, font: regular, color: muted });

  y -= 60;
  page.drawText(copy.issuedFor.toUpperCase(), { x: 70, y, size: 9, font: bold, color: gold });
  y -= 26;
  page.drawText(name || "-", { x: 70, y, size: 22, font: bold, color: ink });

  y -= 40;
  page.drawText(copy.company.toUpperCase(), { x: 70, y, size: 9, font: bold, color: gold });
  y -= 18;
  page.drawText(companyName || "-", { x: 70, y, size: 14, font: regular, color: ink });

  y -= 36;
  page.drawText(copy.issuedOn.toUpperCase(), { x: 70, y, size: 9, font: bold, color: gold });
  y -= 18;
  page.drawText(issuedOn, { x: 70, y, size: 14, font: regular, color: ink });

  y -= 48;
  page.drawText(copy.qualities.toUpperCase(), { x: 70, y, size: 9, font: bold, color: gold });
  y -= 22;

  if (qualitiesByCategory.length === 0) {
    page.drawText(copy.none, { x: 70, y, size: 12, font: regular, color: muted });
  }

  for (const group of qualitiesByCategory) {
    page.drawText(categoryLabel(group.category), { x: 70, y, size: 13, font: bold, color: ink });
    page.drawText(copy.received(group.total), { x: 400, y, size: 10, font: regular, color: muted });
    y -= 16;
    for (const quality of group.qualities) {
      page.drawText(quality.title, { x: 86, y, size: 11, font: regular, color: ink });
      page.drawText(String(quality.count), { x: 480, y, size: 11, font: bold, color: ink });
      y -= 15;
    }
    y -= 10;
  }

  page.drawText(copy.footer, { x: 70, y: 70, size: 9, font: regular, color: muted });

  return pdf.save();
}
