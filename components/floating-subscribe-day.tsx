"use client";

import * as Dialog from "@radix-ui/react-dialog";
import Image from "next/image";
import { usePathname } from "next/navigation";
import { useCallback, useEffect, useRef, useState, type ReactNode } from "react";
import { X } from "lucide-react";
import { LineMark } from "@/components/line-mark";
import { subscribeDayImage } from "@/lib/subscribe-day-image";
import {
  getSubscribeDayCampaign,
  isSubscribeDayPath,
  markSubscribeDayPopupDismissed,
  subscribeDayBoundaries,
  subscribeDayPage,
  wasSubscribeDayPopupDismissed,
  type SubscribeDayCampaign,
} from "@/lib/subscribe-day";
import { siteConfig } from "@/lib/site";
import { useTrackingConsent } from "@/lib/analytics/consent";

/**
 * @invariant Cached/server HTML stays closed; only the browser's current time can open it.
 * @why A page left open switches to the next campaign's poster at its start time, and shows it again even if the previous one was closed.
 * @why The modal makes the page inert, so it must wait until the cookie banner has been answered.
 * @invariant The campaign page already shows this artwork, so the modal would only cover it.
 * @why Live counters can keep background sections exposed by aria-hidden. Native inert also removes those sections from assistive technology and interaction.
 */
export function FloatingSubscribeDay({ image }: { image?: ReactNode }) {
  const [isOpen, setIsOpen] = useState(false);
  const [campaign, setCampaign] = useState<SubscribeDayCampaign | null>(null);
  const consent = useTrackingConsent();
  const pathname = usePathname();
  const onCampaignPage = isSubscribeDayPath(pathname);
  const dismissed = useRef<string | null>(null);
  const previousFocus = useRef<HTMLElement | null>(null);
  const closeButton = useRef<HTMLButtonElement | null>(null);
  const background = useRef<Array<{ element: HTMLElement; inert: boolean }>>([]);

  const restoreBackground = useCallback(() => {
    for (const { element, inert } of background.current) element.toggleAttribute("inert", inert);
    background.current = [];
  }, []);

  useEffect(() => restoreBackground, [restoreBackground]);

  useEffect(() => {
    let timeout: number | undefined;

    function updateVisibility() {
      window.clearTimeout(timeout);
      const now = Date.now();
      const current = getSubscribeDayCampaign(new Date(now));
      setCampaign(current);
      setIsOpen(
        current !== null && dismissed.current !== current.end && !wasSubscribeDayPopupDismissed(current),
      );

      const nextBoundary = subscribeDayBoundaries.find((t) => t > now);
      if (nextBoundary !== undefined) {
        timeout = window.setTimeout(updateVisibility, Math.min(nextBoundary - now, 2_147_483_647));
      }
    }

    function onVisibilityChange() {
      if (document.visibilityState === "visible") updateVisibility();
    }

    updateVisibility();
    window.addEventListener("focus", updateVisibility);
    document.addEventListener("visibilitychange", onVisibilityChange);

    return () => {
      window.clearTimeout(timeout);
      window.removeEventListener("focus", updateVisibility);
      document.removeEventListener("visibilitychange", onVisibilityChange);
    };
  }, []);

  const dismiss = useCallback(() => {
    if (campaign) {
      dismissed.current = campaign.end;
      markSubscribeDayPopupDismissed(campaign);
    }
    setIsOpen(false);
  }, [campaign]);

  if (!campaign) return null;

  return (
    <Dialog.Root open={isOpen && consent !== "pending" && !onCampaignPage} onOpenChange={(open) => !open && dismiss()}>
      <Dialog.Portal>
        <Dialog.Overlay data-promotion-overlay="" className="fixed inset-0 z-[80] bg-black/65" />
        <Dialog.Content
          aria-modal="true"
          className="subscribe-day-popup fixed left-1/2 top-1/2 z-[81] w-[min(32rem,calc(100vw-24px),calc(100dvh-100px))] -translate-x-1/2 -translate-y-1/2 outline-none"
          onOpenAutoFocus={(event) => {
            event.preventDefault();
            previousFocus.current =
              document.activeElement instanceof HTMLElement ? document.activeElement : null;
            const content = closeButton.current?.closest('[role="dialog"]');
            if (content) {
              background.current = Array.from(document.body.children)
                .filter(
                  (element): element is HTMLElement =>
                    element instanceof HTMLElement &&
                    !element.contains(content) &&
                    !element.hasAttribute("data-promotion-overlay") &&
                    !element.hasAttribute("data-radix-focus-guard") &&
                    !["SCRIPT", "STYLE", "LINK"].includes(element.tagName),
                )
                .map((element) => ({ element, inert: element.hasAttribute("inert") }));
              for (const { element } of background.current) element.setAttribute("inert", "");
            }
            closeButton.current?.focus();
          }}
          onCloseAutoFocus={(event) => {
            event.preventDefault();
            restoreBackground();
            if (previousFocus.current?.isConnected) previousFocus.current.focus({ preventScroll: true });
          }}
        >
          <Dialog.Title className="sr-only">{campaign.dialogLabel}</Dialog.Title>
          <Dialog.Description className="sr-only">
            {campaign.description}
          </Dialog.Description>
          <Dialog.Close asChild>
            <button
              ref={closeButton}
              type="button"
              aria-label={campaign.closeLabel}
              className="absolute right-2 top-2 z-10 grid size-11 place-items-center rounded-full bg-red-600 text-white shadow-lg ring-2 ring-amber-200 transition-colors hover:bg-red-700 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-white sm:-right-3 sm:-top-3"
            >
              <X className="size-5" strokeWidth={3} aria-hidden="true" />
            </button>
          </Dialog.Close>
          <div
            className="overflow-hidden rounded-2xl bg-white shadow-[0_24px_64px_rgba(0,0,0,0.45)] ring-4 ring-amber-200"
            data-cta="promo_popup"
          >
            <a
              className="block aspect-square"
              href={siteConfig.lineUrl}
              target="_blank"
              rel="noreferrer"
              onClick={dismiss}
            >
              {image ?? (
                <Image
                  {...subscribeDayImage(campaign)}
                  unoptimized
                  alt={campaign.alt}
                  loading="eager"
                  fetchPriority="high"
                  className="h-auto w-full"
                />
              )}
            </a>
            <a
              href={siteConfig.lineUrl}
              target="_blank"
              rel="noreferrer"
              onClick={dismiss}
              className="flex items-center justify-center gap-2 bg-[#06C755] px-4 py-3.5 text-[15px] font-bold text-neutral-950 transition-colors hover:bg-[#06C755]/90 sm:py-4 sm:text-base"
            >
              <LineMark className="size-6 shrink-0 text-white" />
              {subscribeDayPage.ctaLabel}
            </a>
          </div>
        </Dialog.Content>
      </Dialog.Portal>
    </Dialog.Root>
  );
}
