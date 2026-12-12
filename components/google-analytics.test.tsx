// @vitest-environment-options {"url":"https://www.lgthailand-subscribe.com/contact/"}
import { fireEvent, render, cleanup } from "@testing-library/react";
import { afterEach, expect, it, vi } from "vitest";
import { setTrackingConsent } from "@/lib/analytics/consent";
import { GoogleAnalytics } from "./google-analytics";

vi.mock("next/navigation", () => ({ usePathname: () => "/contact/" }));
vi.mock("next/script", () => ({ default: () => null }));

afterEach(() => {
  cleanup();
  vi.unstubAllEnvs();
  localStorage.clear();
  Reflect.deleteProperty(window, "gtag");
  Reflect.deleteProperty(window, "dataLayer");
});

it("tracks nested contact clicks once, without sending addresses or query strings", () => {
  vi.stubEnv("NEXT_PUBLIC_GA_MEASUREMENT_ID", "G-1P70VTZQZH");
  setTrackingConsent("analytics");
  const view = render(
    <>
      <GoogleAnalytics />
      <div data-cta="floating_line">
        <a href="https://line.me/R/ti/p/%40lgsubscribe">
          <span>LINE</span>
        </a>
      </div>
      <header>
        <a href="tel:+66849748429">Phone</a>
      </header>
      <div data-cta="Bad Value!">
        <a href="mailto:lgsubscribe.th@gmail.com?subject=private">Email</a>
      </div>
      <a href="https://www.lg.com/">Products</a>
      <a href="tel:+6620575757">LG verification hotline</a>
    </>,
  );
  const layer = Reflect.get(window, "dataLayer") as IArguments[];
  const cancelNavigation = (event: MouseEvent) => event.preventDefault();
  document.addEventListener("click", cancelNavigation);
  for (const label of ["LINE", "Phone", "Email", "Products", "LG verification hotline"]) {
    fireEvent.click(view.getByText(label));
  }
  const events = layer
    .map((entry) => Array.from(entry))
    .filter((entry) => entry[0] === "event" && entry[1] === "contact_click");
  expect(events).toEqual(
    [
      ["line", "floating_line"],
      ["phone", "header"],
      ["email", "content"],
    ].map(([method, location]) => [
      "event",
      "contact_click",
      {
        contact_method: method,
        cta_location: location,
        page_path: "/contact/",
        page_location: "https://www.lgthailand-subscribe.com/contact/",
        transport_type: "beacon",
      },
    ]),
  );
  view.unmount();
  document.removeEventListener("click", cancelNavigation);
});

it("does not initialize tracking without a measurement ID", () => {
  vi.stubEnv("NEXT_PUBLIC_GA_MEASUREMENT_ID", "");
  render(<GoogleAnalytics />);
  expect(Reflect.get(window, "gtag")).toBeUndefined();
});
