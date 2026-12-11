import type { SubscribeDayCampaign } from "./subscribe-day";

/**
 * @why Serve the original campaign artwork without resizing, re-encoding, or stale variants.
 */
export function subscribeDayImage(campaign: SubscribeDayCampaign) {
  return { src: campaign.image, width: campaign.imageWidth, height: campaign.imageHeight };
}
