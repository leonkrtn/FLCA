import { ScanEinlesen } from "@/components/admin/ablauf-scan";
import { Kopf } from "@/components/admin/ui";
import { benutzerMitRecht } from "@/lib/auth";

export const metadata = { title: "Ablaufpläne einscannen" };

/** Ausgefüllte, ausgedruckte Ablaufpläne einlesen; die Haken werden nach Durchsicht übernommen. */
export default async function AblaufScan() {
  await benutzerMitRecht("termine");
  return (
    <>
      <Kopf titel="Blätter einscannen" zurueck={{ href: "/admin/ablaufplaene", text: "Ablaufpläne" }} unter="Haken und Bemerkungen von ausgefüllten Ablaufplänen übernehmen." />
      <ScanEinlesen />
    </>
  );
}
