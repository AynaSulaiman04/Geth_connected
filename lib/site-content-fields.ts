export type SiteContentNamespace = "home";

export type SiteContentField = {
  key: string;
  label: string;
  multiline?: boolean;
  /** Image path or URL. Empty keeps the default image shipped in /public. */
  image?: boolean;
  /** External URL. Empty keeps the default (env var, then placeholder). */
  url?: boolean;
};

export type HomeContentSection = {
  id: string;
  title: string;
  description?: string;
  fields: SiteContentField[];
  enOnlySettings?: boolean;
};

/**
 * Every key here is a `landingV2` translation key. The homepage renders each one through
 * `lib/landing-cms.ts`, so a value saved in Superadmin replaces the shipped text for that locale.
 * An empty value falls back to the text in `messages/*.json`.
 */
export const HOME_HERO_FIELDS: SiteContentField[] = [
  { key: "heroEyebrow", label: "Eyebrow" },
  { key: "h1a", label: "Headline (line 1)" },
  { key: "h1b", label: "Headline (line 2, accent)" },
  { key: "heroLead", label: "Supporting paragraph", multiline: true },
  { key: "seeHow", label: "Secondary CTA label" },
  { key: "t1", label: "Trust label 1" },
  { key: "t2", label: "Trust label 2" },
  { key: "t3", label: "Trust label 3" }
];

export const HOME_MARQUEE_SETTING_FIELDS: SiteContentField[] = [
  { key: "marqueeEnabled", label: "Enable marquee" },
  { key: "marqueeScrollSpeed", label: "Scroll speed (seconds)" },
  { key: "marqueeBackgroundColor", label: "Background colour" },
  { key: "marqueeTextColor", label: "Text colour" },
  { key: "marqueeDividerStyle", label: "Divider style" }
];

export const HOME_HOW_IT_WORKS_FIELDS: SiteContentField[] = [
  { key: "howEye", label: "Eyebrow" },
  { key: "howT", label: "Section title", multiline: true },
  { key: "s1t", label: "Step 1 title" },
  { key: "s1c", label: "Step 1 description", multiline: true },
  { key: "s2t", label: "Step 2 title" },
  { key: "s2c", label: "Step 2 description", multiline: true },
  { key: "s3t", label: "Step 3 title" },
  { key: "s3c", label: "Step 3 description", multiline: true },
  { key: "s4t", label: "Step 4 title" },
  { key: "s4c", label: "Step 4 description", multiline: true },
  { key: "s5t", label: "Step 5 title" },
  { key: "s5c", label: "Step 5 description", multiline: true }
];

export const HOME_AUDIENCE_FIELDS: SiteContentField[] = [
  { key: "aEye", label: "Section eyebrow" },
  { key: "aT", label: "Section title" },
  { key: "a1l", label: "Companies eyebrow" },
  { key: "a1t", label: "Companies title" },
  { key: "a1c", label: "Companies copy", multiline: true },
  { key: "a2l", label: "Managers eyebrow" },
  { key: "a2t", label: "Managers title" },
  { key: "a2c", label: "Managers copy", multiline: true },
  { key: "a3l", label: "Employees eyebrow" },
  { key: "a3t", label: "Employees title" },
  { key: "a3c", label: "Employees copy", multiline: true }
];

export const HOME_CARDS_FIELDS: SiteContentField[] = [
  { key: "cEye", label: "Eyebrow" },
  { key: "cT", label: "Section title" },
  { key: "cP", label: "Section copy", multiline: true }
];

export const HOME_TEAMDAY_FIELDS: SiteContentField[] = [
  { key: "gEye", label: "Eyebrow" },
  { key: "gT", label: "Headline" },
  { key: "gP", label: "Supporting paragraph", multiline: true },
  { key: "gCta", label: "Button label (also used on the final CTA)" },
  { key: "teamdayUrl", label: "Calendar link (external URL, PLACEHOLDER until set)", url: true },
  { key: "teamdayImage", label: "Teamday picture (path or URL, optional)", image: true }
];

export const HOME_MOMENT_FIELDS: SiteContentField[] = [
  { key: "mEye", label: "Eyebrow" },
  { key: "mT", label: "Headline" },
  { key: "mP", label: "Supporting paragraph", multiline: true },
  { key: "mPrice", label: "Secondary link label" },
  { key: "photoAlt", label: "Picture alt text" },
  { key: "momentImage", label: "Moment picture (path or URL, optional)", image: true }
];

export const HOME_FINAL_CTA_FIELDS: SiteContentField[] = [
  { key: "ctaEye", label: "Banner eyebrow" },
  { key: "ctaT", label: "Headline" },
  { key: "ctaP", label: "Supporting paragraph", multiline: true }
];

export const HOME_CMS_SECTIONS: HomeContentSection[] = [
  {
    id: "hero",
    title: "Hero Section",
    description: "Headline, supporting copy and trust labels above the fold.",
    fields: HOME_HERO_FIELDS
  },
  {
    id: "marquee",
    title: "Animated Marquee / Trust Bar",
    description: "Scrolling bar directly below the hero. Visual settings apply to both languages; text items are per language.",
    fields: HOME_MARQUEE_SETTING_FIELDS,
    enOnlySettings: true
  },
  {
    id: "how-it-works",
    title: "How It Works Section",
    description: "Five-step section explaining the GETH recognition flow.",
    fields: HOME_HOW_IT_WORKS_FIELDS
  },
  {
    id: "audience",
    title: "Audience Section",
    description: "Three audience cards for companies, managers and employees.",
    fields: HOME_AUDIENCE_FIELDS
  },
  {
    id: "cards",
    title: "Card Deck Section",
    description: "Heading above the card carousel. The cards themselves are managed in the card library.",
    fields: HOME_CARDS_FIELDS
  },
  {
    id: "teamday",
    title: "Teamday Section",
    description: "Replaces the former 'Visible growth' section. Its button opens the calendar link below.",
    fields: HOME_TEAMDAY_FIELDS
  },
  {
    id: "moment",
    title: "Moment Section",
    description: "Photo and text section near the bottom of the homepage.",
    fields: HOME_MOMENT_FIELDS
  },
  {
    id: "final-cta",
    title: "Footer CTA Banner",
    description: "Call-to-action band above the site footer. Its button uses the teamday button label and calendar link.",
    fields: HOME_FINAL_CTA_FIELDS
  }
];

export const MARQUEE_ITEMS_FIELD: SiteContentField = { key: "marqueeItems", label: "Marquee items (JSON)" };

export const ALL_HOME_CONTENT_FIELDS: SiteContentField[] = [
  ...HOME_CMS_SECTIONS.flatMap((section) => section.fields),
  MARQUEE_ITEMS_FIELD
];
