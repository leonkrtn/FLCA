import Link from "@/components/ort-link";
import { Formular, Senden } from "@/components/admin/formular";
import { Marke } from "@/components/admin/ui";
import { Zeile } from "@/components/mobil/teile";
import { FotoReihe } from "@/components/admin/zusatz-bereich";
import { meldungStatus } from "@/lib/aktionen/team";
import { zusatzAnlegenAktion } from "@/lib/aktionen/zusatz";
import { arbeitsMinuten } from "@/lib/auftrag-regeln";
import { weich } from "@/lib/fehler";
import { datumKurzText, datumZeit, zeit } from "@/lib/format";
import { auftragZeiten, type Meldung, MELDUNG_STATUS, MELDUNG_TEXT, meldungenZumTermin } from "@/lib/werkstatt";
import { stunden } from "@/lib/zeiterfassung";
import { zusatzFotos, zusatzZumTermin } from "@/lib/zusatz/daten";

/** Knöpfe zum Abarbeiten einer Meldung: Teile erst bestellt, dann da; Befunde gleich erledigt. */
export function MeldungKnoepfe({ m }: { m: Meldung }) {
  return (
    <Formular aktion={meldungStatus.bind(null, m.id)} className="contents">
      {m.art === "teil" && m.status === "offen" ? <Senden art="rahmen" name="status" value="bestellt" vorab="Bestellt">Bestellt</Senden> : null}
      {m.status !== "erledigt" ? (
        <Senden art="rahmen" name="status" value="erledigt" vorab="Erledigt">
          {m.art === "teil" ? "Ist da" : "Erledigt"}
        </Senden>
      ) : (
        <Senden art="rahmen" name="status" value="offen" vorab="Wieder offen">Wieder öffnen</Senden>
      )}
    </Formular>
  );
}

export function MeldungZeile({ m, mitTermin = false, basis = "/admin", fotos = [], anbieten = false }: { m: Meldung; mitTermin?: boolean; basis?: string; fotos?: { id: string; url: string }[]; anbieten?: boolean }) {
  return (
    <li>
      <div className="grid content-between gap-3 px-4 py-3 md:grid-cols-[minmax(0,1fr)_auto] md:items-center">
      <div className="min-w-0">
        <p>
          <span className="font-semibold">{MELDUNG_TEXT[m.art]}{m.art === "teil" ? ` · ${String(m.menge).replace(".", ",")} ×` : ""}</span> {m.text}{" "}
          {m.dringend && m.status !== "erledigt" ? <Marke ton="warnung">dringend</Marke> : null}
        </p>
        <p className="text-sm text-grau">
          {m.profil?.name ?? "?"} · {datumZeit(m.erstellt_am)} · {MELDUNG_STATUS[m.status]}
          {m.minuten ? ` · geschätzt ${stunden(m.minuten)}` : ""}
          {mitTermin && m.termin ? (
            <>
              {" · "}
              <Link href={`${basis}/termine/${m.termin.id}`} className="underline">
                {m.termin.leistung_name}
                {m.termin.fahrzeug ? `, ${m.termin.fahrzeug.kennzeichen}` : ""} ({m.termin.beginn ? datumKurzText(m.termin.beginn) : "ohne Termin"})
              </Link>
            </>
          ) : null}
        </p>
        <FotoReihe fotos={fotos} />
      </div>
      <div className="knopfreihe md:gleich">
        {anbieten && m.status !== "erledigt" ? (
          <Formular aktion={zusatzAnlegenAktion.bind(null, m.termin_id, m.id, basis === "/app" ? "app" : "admin")}>
            <Senden vorab="Wird angelegt">Dem Kunden anbieten</Senden>
          </Formular>
        ) : null}
        <MeldungKnoepfe m={m} />
      </div>
      </div>
    </li>
  );
}

/**
 * Was die Werkstatt am Termin gemeldet und gestempelt hat (Terminseite in Verwaltung und Handy-App).
 * Ohne Meldungen und Zeiten bleibt der Abschnitt weg.
 */
export async function AusDerWerkstatt({ terminId, basis = "/admin" }: { terminId: string; basis?: string }) {
  const [meldungen, zeiten] = await Promise.all([
    weich(meldungenZumTermin(terminId), [], "Meldungen am Termin"),
    weich(auftragZeiten([terminId]), [], "Arbeitszeit am Termin"),
  ]);
  if (!meldungen.length && !zeiten.length) return null;
  // Fotos zur Meldung und „Dem Kunden anbieten“ gibt es erst mit der Migration für Zusatzarbeiten
  const zusatz = meldungen.length ? await weich(zusatzZumTermin(terminId), null, "Zusatzarbeiten zu den Meldungen") : null;
  const fotos = zusatz ? await weich(zusatzFotos(terminId), [], "Fotos zu den Meldungen") : [];
  return (
    <div className="grid gap-2">
      {meldungen.length ? (
        <ul className="liste">
          {meldungen.map((m) => (
            <MeldungZeile key={m.id} m={m} basis={basis} fotos={fotos.filter((f) => f.meldung_id === m.id)} anbieten={Boolean(zusatz) && !zusatz?.some((z) => z.meldung_id === m.id && z.status !== "zurueckgezogen")} />
          ))}
        </ul>
      ) : null}
      {zeiten.length ? (
        <ul className="liste">
          <Zeile titel="Arbeitszeit am Auftrag" unter="füllt leere Lohnpositionen im Rechnungsentwurf" rechts={<span className="zahlen font-semibold">{stunden(arbeitsMinuten(zeiten))}</span>} />
          {zeiten.map((z) => (
            <Zeile key={z.id} titel={z.profil?.name ?? "?"} unter={`${datumKurzText(z.beginn)} ${zeit(z.beginn)}–${z.ende ? zeit(z.ende) : "läuft"}`} rechts={<span className="zahlen">{stunden(arbeitsMinuten([z]))}</span>} />
          ))}
        </ul>
      ) : null}
    </div>
  );
}
