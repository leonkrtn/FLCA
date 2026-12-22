import Link from "@/components/ort-link";
import { Formular, Senden } from "@/components/admin/formular";
import { Marke } from "@/components/admin/ui";
import { DateiKnopf } from "@/components/mobil/datei-knopf";
import { planNummer, planZumTermin } from "@/lib/ablauf/daten";
import { ablaufAmTermin } from "@/lib/aktionen/ablauf";
import { weich } from "@/lib/fehler";

/**
 * Ablaufplan am Termin (Verwaltung und Werkstatt-App, `ort`): Stand und Links, sonst „Ablaufplan anlegen“. Die Punkte
 * kommen dann aus den Leistungen des Termins (Preisliste → „Ablauf in der Werkstatt“).
 */
export async function AblaufAmTermin({ terminId, ort = "admin" }: { terminId: string; ort?: "admin" | "app" }) {
  const p = await weich(planZumTermin(terminId), null, "Ablaufplan am Termin");
  if (!p) {
    return (
      <Formular aktion={ablaufAmTermin.bind(null, terminId, ort)} className="grid gap-2">
        <p className="text-sm text-grau">Schritte zum Abhaken für die Werkstatt, in der Team-App oder ausgedruckt. Nicht nötig für jeden Termin.</p>
        <div>
          <Senden art="rahmen" vorab="Angelegt">Ablaufplan anlegen</Senden>
        </div>
      </Formular>
    );
  }
  return (
    <div className="grid gap-3">
      <Link href={`/${ort}/ablaufplaene/${p.id}`} className="flex items-center justify-between gap-3 hover:underline">
        <span className="min-w-0">
          <span className="zahlen">{planNummer(p)}</span> · {p.gesamt - p.offen} von {p.gesamt} erledigt
        </span>
        {p.erledigt_am ? <Marke ton="ok">abgeschlossen</Marke> : p.offen < p.gesamt ? <Marke ton="warnung">in Arbeit</Marke> : <Marke ton="hell">offen</Marke>}
      </Link>
      <div className="knopfreihe">
        <Link href={`/${ort}/ablaufplaene/${p.id}`} className="knopf knopf-rahmen knopf-klein">{ort === "app" ? "Öffnen und einscannen" : "Öffnen"}</Link>
        <DateiKnopf art="datei" href={`/admin/ablaufplaene/${p.id}/pdf`} className="knopf knopf-rahmen knopf-klein">Drucken</DateiKnopf>
      </div>
    </div>
  );
}
