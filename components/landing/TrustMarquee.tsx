import type { CSSProperties } from "react";
import type { MarqueeConfig } from "@/lib/marquee-config";

/**
 * Animated trust bar driven by the Superadmin marquee settings. The item list is rendered twice so
 * the CSS loop (translateX -50%) restarts seamlessly. Motion is disabled for reduced-motion users.
 */
export function TrustMarquee({ config, label }: { config: MarqueeConfig; label: string }) {
  if (!config.enabled || config.items.length === 0) return null;

  const style = {
    "--marquee-duration": `${config.scrollSpeed}s`,
    ...(config.backgroundColor ? { "--marquee-bg": config.backgroundColor } : {}),
    ...(config.textColor ? { "--marquee-fg": config.textColor } : {})
  } as CSSProperties;

  const loop = [...config.items, ...config.items];

  return (
    <div className={`lp-marquee lp-marquee-divider-${config.dividerStyle}`} style={style} role="region" aria-label={label}>
      <div className="lp-marquee-track">
        {loop.map((item, index) => (
          <span key={`${index}-${item}`} aria-hidden={index >= config.items.length ? true : undefined}>
            {item}
          </span>
        ))}
      </div>
    </div>
  );
}
