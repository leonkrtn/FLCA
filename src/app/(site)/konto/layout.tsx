import type { Metadata, Viewport } from "next";
import { Auffrischen } from "@/components/auffrischen";

export const metadata: Metadata = {
  title: { default: "Kundenkonto", template: "%s · Kundenkonto" },
  manifest: "/konto/manifest.webmanifest",
  appleWebApp: { capable: true, title: "FLC Konto", statusBarStyle: "black-translucent" },
  icons: { apple: "/icons/konto-apple.png" },
  robots: { index: false, follow: false },
};

export const viewport: Viewport = { themeColor: "#262423", viewportFit: "cover" };

/**
 * Kundenkonto: Teil der dunklen Website (Kopf, Fuß und Leiste kommen aus dem Layout von (site)), lässt sich
 * aber auch auf den Home-Bildschirm legen. Dann holt <Auffrischen> beim Zurückkehren den neuen Stand.
 */
export default function KontoLayout({ children }: { children: React.ReactNode }) {
  return (
    <div className="handy-app konto-app">
      {children}
      <Auffrischen />
    </div>
  );
}
