"use client";

import { useEffect } from "react";

/**
 * The backoffice cookie is SameSite=Strict, so it is not sent when claude.ai (another site) opens the authorize page.
 * Reloading the same URL from this page is a same-site navigation, which carries the cookie.
 * @invariant runs once: the retry marker stops a loop; the server sends the user to login if there is still no session
 */
export function OAuthSessionRetry() {
  useEffect(() => {
    const url = new URL(window.location.href);
    url.searchParams.set("lg_retry", "1");
    window.location.replace(url.toString());
  }, []);
  return <p className="text-sm text-[#74797e]">กำลังตรวจการเข้าสู่ระบบ…</p>;
}
