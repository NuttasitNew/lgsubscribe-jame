import type { Metadata } from "next";

export const metadata: Metadata = {
  title: {
    default: "Backoffice",
    template: "%s | Backoffice",
  },
  robots: { index: false, follow: false, nocache: true },
};

/**
 * @why Login is public. All internal pages live inside (protected) and verify sessions.
 */
export default function ProtectedBackofficeLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  return <>{children}</>;
}
