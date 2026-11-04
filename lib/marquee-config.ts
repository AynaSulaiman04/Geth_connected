export type MarqueeDividerStyle = "line" | "dot" | "none";

export type MarqueeConfig = {
  enabled: boolean;
  scrollSpeed: number;
  backgroundColor: string;
  textColor: string;
  dividerStyle: MarqueeDividerStyle;
  items: string[];
};

export const DEFAULT_MARQUEE_ITEMS_EN = [
  "Recognition That Lasts",
  "Privacy First",
  "Stronger Cultures",
  "AI-Powered Insights",
  "Human Recognition",
  "Measurable Culture"
];

export const DEFAULT_MARQUEE_ITEMS_NL = [
  "Waardering die blijft",
  "Privacy first",
  "Sterkere culturen",
  "AI-gestuurde inzichten",
  "Menselijke waardering",
  "Meetbare cultuur"
];

export const MARQUEE_SETTING_KEYS = [
  "marqueeEnabled",
  "marqueeScrollSpeed",
  "marqueeBackgroundColor",
  "marqueeTextColor",
  "marqueeDividerStyle"
] as const;

export const DEFAULT_MARQUEE_SETTINGS: Record<string, string> = {
  marqueeEnabled: "1",
  marqueeScrollSpeed: "42",
  marqueeBackgroundColor: "",
  marqueeTextColor: "",
  marqueeDividerStyle: "line"
};

export function getDefaultMarqueeItemsForLocale(locale: string) {
  return locale === "nl" ? DEFAULT_MARQUEE_ITEMS_NL : DEFAULT_MARQUEE_ITEMS_EN;
}

export function parseMarqueeItems(raw: string | undefined) {
  if (!raw?.trim()) return [];

  try {
    const parsed = JSON.parse(raw) as unknown;
    if (!Array.isArray(parsed)) return [];
    return parsed.map((item) => String(item).trim()).filter(Boolean);
  } catch {
    return [];
  }
}

export function parseMarqueeDividerStyle(value: string | undefined): MarqueeDividerStyle {
  if (value === "dot" || value === "none") return value;
  return "line";
}

function normalizeMarqueeColor(value: string, defaultHex: string) {
  const normalized = value.trim().toLowerCase();
  if (!normalized || normalized === defaultHex.toLowerCase()) return "";
  return normalized;
}

/**
 * Builds the public marquee config. Visual settings come from the English overrides (they are
 * stored once, for both languages); items come from the overrides of the visitor's locale.
 */
export function buildMarqueeConfig(
  settingOverrides: Record<string, string>,
  itemOverrides: Record<string, string>,
  locale: string
): MarqueeConfig {
  const setting = (key: keyof typeof DEFAULT_MARQUEE_SETTINGS) =>
    settingOverrides[key]?.trim() || DEFAULT_MARQUEE_SETTINGS[key];

  const speed = Number(setting("marqueeScrollSpeed"));
  const storedItems = parseMarqueeItems(itemOverrides.marqueeItems);

  return {
    enabled: setting("marqueeEnabled") !== "0",
    scrollSpeed: Number.isFinite(speed) && speed >= 8 ? speed : Number(DEFAULT_MARQUEE_SETTINGS.marqueeScrollSpeed),
    backgroundColor: normalizeMarqueeColor(setting("marqueeBackgroundColor"), "#fffdf8"),
    textColor: normalizeMarqueeColor(setting("marqueeTextColor"), "#2a173d"),
    dividerStyle: parseMarqueeDividerStyle(setting("marqueeDividerStyle")),
    items: storedItems.length ? storedItems : getDefaultMarqueeItemsForLocale(locale)
  };
}
