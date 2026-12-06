import type { Metadata, Viewport } from "next";
import { cookies, headers } from "next/headers";
import { after } from "next/server";
import { PriceListBrowser } from "@/feature/staff/price-list/components/price-list-browser";
import { bangkokToday, getPriceList, groupByModel } from "@/lib/price-list";
import { subscribeDayCombos } from "@/lib/subscribe-day";
import {
  accessCookie,
  deviceCookie,
  logAccess,
  normalizeDeviceId,
  readAccessCode,
} from "@/lib/price-list-access";
import { googleCookie, googleEnabled, parseIdentityToken } from "@/lib/price-list-google";
import { PriceListGate } from "@/feature/staff/price-list/components/price-list-gate";

/**
 * @invariant Staff tool on its own hostname: never index it and drop every hint of the public site (brand title, canonical, Open Graph, keywords) the root layout would add.
 */
export const metadata: Metadata = {
  title: { absolute: "ราคาและตารางผ่อน" },
  description: null,
  keywords: null,
  authors: null,
  creator: null,
  publisher: null,
  category: null,
  alternates: null,
  openGraph: null,
  twitter: null,
  manifest: null,
  robots: { index: false, follow: false },
};

export const viewport: Viewport = {
  width: "device-width",
  initialScale: 1,
  themeColor: "#ffffff",
};

/**
 * @invariant Staff only: their Google account (when configured) + any active code from the backoffice; every open is logged per code with the account.
 * @invariant Staff quote Subscription only: outright (ซื้อขาด) rows are left out of the page.
 */
export default async function PriceListPage({
  searchParams,
}: {
  searchParams: Promise<{
    model?: string | string[];
    customer?: string | string[];
    cart?: string | string[];
    google?: string | string[];
  }>;
}) {
  const jar = await cookies();
  const needGoogle = googleEnabled();
  const identity = parseIdentityToken(jar.get(googleCookie)?.value);
  const code = await readAccessCode(jar.get(accessCookie)?.value).catch(() => null);
  if (!code || (needGoogle && !identity)) {
    const { google } = await searchParams;
    return (
      <PriceListGate
        google={needGoogle ? (identity ? { email: identity.email, name: identity.name } : "required") : null}
        googleError={typeof google === "string" ? google : undefined}
      />
    );
  }
  const requestHeaders = new Headers(await headers());
  const deviceId = normalizeDeviceId(jar.get(deviceCookie)?.value);
  after(() => logAccess(code, "view", requestHeaders, { deviceId, identity }).catch(() => undefined));

  const { model, customer, cart } = await searchParams;
  const priceList = getPriceList();
  return (
    <PriceListBrowser
      models={groupByModel(priceList.items.filter((item) => item.saleType !== "Outright"))}
      meta={{ source: priceList.source, version: priceList.version, period: priceList.period }}
      initialModel={typeof model === "string" ? model : undefined}
      initialCustomer={customer === "new" || customer === "existing" ? customer : undefined}
      initialCart={typeof cart === "string" ? cart : undefined}
      combos={[...priceList.combos.map((c) => ({ ...c, source: "pdf" as const })), ...subscribeDayCombos]}
      today={bangkokToday()}
      accessCode={code}
    />
  );
}
