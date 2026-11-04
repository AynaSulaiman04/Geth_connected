import { DEFAULT_MARQUEE_SETTINGS } from "@/lib/marquee-config";
import { getDefaultMarqueeItemsSerialized } from "@/lib/home-cms-defaults";
import { ALL_HOME_CONTENT_FIELDS } from "@/lib/site-content-fields";
import { siteConfig } from "@/lib/site-config";

type Translator = (key: string) => string;

/** Shipped image for each image field. An empty value means the section has no picture by default. */
const IMAGE_DEFAULTS: Record<string, string> = {
  momentImage: "/assets/geth-recognition-moment.png",
  teamdayImage: ""
};

/**
 * Default text shown in the Superadmin editor for each field: the `landingV2` copy for that locale,
 * the marquee defaults and the configured calendar link. These are shown as placeholders, so an
 * untouched field stays empty in the database and keeps following the shipped copy.
 */
export function buildHomeCmsDefaults(locale: "en" | "nl", landing: Translator) {
  const defaults: Record<string, string> = {};

  for (const field of ALL_HOME_CONTENT_FIELDS) {
    if (field.key === "marqueeItems") continue;

    if (field.key.startsWith("marquee")) {
      defaults[field.key] = DEFAULT_MARQUEE_SETTINGS[field.key] ?? "";
    } else if (field.key === "teamdayUrl") {
      defaults[field.key] = siteConfig.teamdayUrl;
    } else if (field.image) {
      defaults[field.key] = IMAGE_DEFAULTS[field.key] ?? "";
    } else {
      defaults[field.key] = landing(field.key);
    }
  }

  defaults.marqueeItems = getDefaultMarqueeItemsSerialized(locale);

  return defaults;
}
