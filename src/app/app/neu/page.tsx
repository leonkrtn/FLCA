import { TerminFormular } from "@/components/admin/termin-formular";
import { MobilKopf } from "@/components/mobil/teile";
import { eintragenAktion } from "@/lib/aktionen/termine";
import { benutzerMitRecht } from "@/lib/auth";
import { kalenderHref, kalLesen, kalWert } from "@/lib/kalender-ansicht";
import { kundenSuchen, kundenWahl } from "@/lib/kunden";
import { terminVorgabeAus } from "@/lib/sprache/vorgabe";
import { db } from "@/lib/supabase/admin";
import { kvVorlage } from "@/lib/termin-daten";
import { istTerminLeistung, type Leistung } from "@/lib/termine";
import { berlinDatum, berlinUhrzeit, istDatum } from "@/lib/zeit";

export const metadata = { title: "Termin eintragen" };

export default async function Neu({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  await benutzerMitRecht("termine");
  // Vom Sprechen: erkannte Angaben stehen in der Adresse; ?kunde=…&fz=… wählt den Kunden aus der Kartei vor
  const s = await searchParams;
  const vorgabe = terminVorgabeAus(s);
  // ?kv=… Termin zu einem Kostenvoranschlag, ?auftrag=1 Werkstattauftrag gleich mit anlegen
  const kv = await kvVorlage(s.kv);
  const mitAuftrag = s.auftrag === "1";
  // Aus dem Kalender: Tag, Uhrzeit und Person der angetippten Stelle; kal=… führt danach dorthin zurück
  const kal = kalLesen(s.kal);
  const datum = istDatum(s.datum) ? s.datum : berlinDatum();
  const mitarbeiter = typeof s.an === "string" && /^[0-9a-f-]{36}$/.test(s.an) ? s.an : undefined;
  // „Neuer Werkstattauftrag“ (weiter=auftrag): Das Auto steht meist schon da, also jetzt, auf die Viertelstunde
  // abgerundet; danach geht es direkt in die Positionen
  const gleichPositionen = mitAuftrag && s.weiter === "auftrag";
  const [h, m] = berlinUhrzeit(new Date()).split(":").map(Number);
  const jetzt = `${String(h).padStart(2, "0")}:${String(m - (m % 15)).padStart(2, "0")}`;
  const uhrzeit = typeof s.uhrzeit === "string" && /^([01]\d|2[0-3]):[0-5]\d$/.test(s.uhrzeit) ? s.uhrzeit : gleichPositionen ? jetzt : undefined;
  const [{ data: l }, { data: team }, zuletzt, kunde] = await Promise.all([
    db().from("leistungen").select("*").order("sortierung"),
    db().from("profile").select("id, name").eq("aktiv", true).not("rolle", "is", null).order("name"),
    kundenSuchen("", 8),
    kundenWahl(kv?.kundeId ?? s.kunde, kv?.fahrzeugId ?? s.fz),
  ]);
  return (
    <>
      <MobilKopf
        titel={mitAuftrag ? "Neuer Auftrag" : "Termin eintragen"}
        unter={vorgabe ? "Aus der Sprachaufnahme, bitte prüfen" : kv ? `Zum Kostenvoranschlag ${kv.nummer}` : mitAuftrag ? "Termin und Werkstattauftrag in einem" : "Ist sofort bestätigt"}
        zurueck={vorgabe ? "/app/sprechen" : kv ? `/app/kostenvoranschlaege/${kv.id}` : kal ? kalenderHref(kal) : kunde ? `/app/kunden/${kunde.kunde.id}` : undefined}
      />
      <div className="bg-weiss p-4">
        <TerminFormular kompakt aktion={eintragenAktion.bind(null, "/app/termine")} leistungen={((l ?? []) as Leistung[]).filter(istTerminLeistung)} team={team ?? []} datum={datum} uhrzeit={uhrzeit} mitarbeiter={mitarbeiter} vorgabe={vorgabe} kunde={kunde} zuletzt={zuletzt}
          leistungIds={kv?.leistungIds}
          versteckt={{ ...(kv && { kv: kv.id }), ...(mitAuftrag && { auftrag: "1" }), ...(gleichPositionen && { weiter: "auftrag" }), ...(kal && !kv && { kal: kalWert(kal) }) }}
          knopf={gleichPositionen ? "Auftrag anlegen und Positionen eintragen" : mitAuftrag ? "Termin und Auftrag anlegen" : "Termin eintragen"}
        />
      </div>
    </>
  );
}
