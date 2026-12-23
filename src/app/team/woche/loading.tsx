import { MobilSkelett } from "@/components/skelett";

/** Kopf und Reiter („Heute, Woche, Urlaub, Zeiten“) stehen sofort, darunter der Inhalt der Seite. */
export default function Laden() {
  return <MobilSkelett reiter links gruppen={[7]} />;
}
