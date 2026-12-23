"use client";

import { usePathname } from "next/navigation";
import { useOrt } from "@/components/ort-link";
import { MobilReiter } from "./teile";

/**
 * „Meine Arbeit“ in der Werkstatt-App: Die Seiten kommen aus der Team-App, deren Tab-Leiste es hier nicht gibt.
 * Diese Reiter im Band des Kopfs ersetzen sie; in der Team-App selbst erscheinen sie nicht (leeres Band: keins).
 */
export function EigeneReiter({ zeiten }: { zeiten: boolean }) {
  const { app } = useOrt();
  const pfad = usePathname();
  if (!app) return null;
  return (
    <MobilReiter
      aktiv={pfad}
      eintraege={[
        { href: "/app/ich", text: "Heute" },
        { href: "/app/ich/woche", text: "Woche" },
        { href: "/app/ich/abwesenheit", text: "Urlaub" },
        ...(zeiten ? [{ href: "/app/ich/zeiten", text: "Zeiten" }] : []),
      ]}
    />
  );
}
