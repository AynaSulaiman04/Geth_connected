"use client";

import { useEffect } from "react";

/** Jumps to the mobile app through its custom link as soon as the page loads. The buttons on the page remain as the fallback. */
export function OpenAppRedirect({ url }: { url: string }) {
  useEffect(() => {
    window.location.href = url;
  }, [url]);

  return null;
}
