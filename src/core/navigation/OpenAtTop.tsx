"use client";

import { usePathname } from "next/navigation";
import { useEffect, useLayoutEffect, useRef } from "react";

/**
 * Opens every page at its top when a link leads to it. Next skips its own scroll while the new
 * page's start is still inside the window, so on a slow connection the short loading screen left
 * people part-way down, below the title. Going back keeps the place; a #target is left to the browser.
 */
export function OpenAtTop() {
  const pathname = usePathname();
  const last = useRef(pathname);
  const byHistory = useRef(false);

  useEffect(() => {
    const onPopState = () => {
      byHistory.current = true;
    };
    const onClick = () => {
      byHistory.current = false;
    };
    window.addEventListener("popstate", onPopState);
    window.addEventListener("click", onClick, true);
    return () => {
      window.removeEventListener("popstate", onPopState);
      window.removeEventListener("click", onClick, true);
    };
  }, []);

  useLayoutEffect(() => {
    if (last.current === pathname) return;
    last.current = pathname;
    if (byHistory.current || window.location.hash) return;
    window.scrollTo({ top: 0, behavior: "instant" });
  }, [pathname]);

  return null;
}
