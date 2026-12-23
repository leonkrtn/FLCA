import Link from "@/components/ort-link";
import { Formular, Senden } from "./formular";
import { PositionenUebersicht } from "./positionen-uebersicht";
import { Abschnitt, Angaben, Feld } from "./ui";
import { Klappe } from "@/components/mobil/klappe";
import { ZeilenPfeil } from "@/components/mobil/teile";
import { bezahltAktion, erinnernAktion, korrekturAktion, stornoAktion, unbezahltAktion, versendenAktion } from "@/lib/aktionen/rechnungen";
import { datum, datumZeit, euro } from "@/lib/format";
import { fassungsNummer, offenerBetrag } from "@/lib/rechnung/korrektur";
import type { Bezug, KorrekturStand, Rechnung } from "@/lib/rechnung/rechnungen";
import { berlinDatum } from "@/lib/zeit";

/** Gestellte Rechnung: nur noch ansehen, senden, Zahlung vermerken, korrigieren, stornieren. */
export function RechnungAnsicht({
  r,
  basis,
  bezuege,
  erinnerung,
  whatsapp,
  verlauf,
}: {
  r: Rechnung;
  basis: "/admin/rechnungen" | "/app/rechnungen";
  bezuege: { original: Bezug | null; stornoDesOriginals: Bezug | null; storno: Bezug | null; korrektur: Bezug | null };
  /** Nur bei überfälligen Rechnungen (`erinnerungStand`) */
  erinnerung?: { zuletzt: string | null } | null;
  /** Knopf „Per WhatsApp schicken“ (nur in der App) */
  whatsapp?: React.ReactNode;
  verlauf?: React.ReactNode;
}) {
  // Mit Leitweg-ID (Behörde) ist die E-Rechnung eine XRechnung, sonst ZUGFeRD EN 16931 (siehe zugferd.ts).
  const xrechnung = Boolean(r.empfaenger.leitweg_id?.trim());
  const verweis = (b: Bezug) => (
    <Link href={`${basis}/${b.id}`} className="underline">
      {b.nummer ?? "Entwurf"}
    </Link>
  );
  const bereits = r.bereits_bezahlt_cent ?? 0;
  const offen = offenerBetrag(r);
  const korrigierbar = ["gestellt", "bezahlt"].includes(r.status) && !r.storno_zu;
  const korrekturEntwurf = bezuege.korrektur?.status === "entwurf" ? bezuege.korrektur : null;
  const zahlungsknoepfe =
    r.status === "gestellt" ? (
      // Offen ist ein Storno nur, wenn auf das Original gezahlt wurde: Dann geht Geld zurück an den Kunden.
      <Formular aktion={bezahltAktion.bind(null, r.id)} className="knopfreihe mt-4">
        <input type="hidden" name="am" value={berlinDatum()} />
        <Senden name="zahlungsart" value="bar" vorab={r.storno_zu ? "Erstattet" : "Bezahlt"}>{r.storno_zu ? "Bar erstattet" : "Bar bezahlt"}</Senden>
        <Senden name="zahlungsart" value="ueberweisung" vorab={r.storno_zu ? "Erstattet" : "Bezahlt"}>{r.storno_zu ? "Überwiesen" : "Überweisung da"}</Senden>
      </Formular>
    ) : null;
  return (
    <div className="spalten">
      <div>
        <Abschnitt titel={r.storno_zu ? "Erstattung" : "Zahlung"}>
          <div className="flex items-center justify-between gap-4">
            <span>
              <span className="block font-semibold">
                {r.status === "bezahlt" ? (r.storno_zu ? "Erstattet" : "Bezahlt") : r.status === "storniert" ? "Storniert" : r.storno_zu ? "Zu erstatten" : "Offen"}
              </span>
              <span className="zahlen block text-sm text-grau">
                {r.bezahlt_am ? `${datum(r.bezahlt_am)}, ${r.zahlungsart === "bar" ? "bar" : "Überweisung"}` : r.status === "gestellt" && !r.storno_zu ? `fällig am ${datum(r.faellig_am)}` : `vom ${datum(r.rechnungsdatum)}`}
              </span>
            </span>
            <span className="zahlen text-2xl font-semibold">{euro(r.status === "gestellt" ? Math.abs(offen) : r.summe_brutto_cent)}</span>
          </div>
          {bereits ? (
            <p className="zahlen mt-1 text-sm text-grau">
              {euro(bereits)} sind schon auf {bezuege.original?.nummer ?? "das Original"} bezahlt, {offen < 0 ? `zu erstatten ${euro(-offen)}` : offen > 0 ? `offen ${euro(offen)}` : "nichts mehr offen"}.
            </p>
          ) : null}
          {zahlungsknoepfe}
          {erinnerung ? (
            <Formular aktion={erinnernAktion.bind(null, r.id)} className="mt-4 grid gap-2 border-t border-linie pt-4">
              <p className="hinweis hinweis-rot">Überfällig seit {datum(r.faellig_am)}. {erinnerung.zuletzt ? `Zuletzt erinnert am ${datumZeit(erinnerung.zuletzt)}.` : "Noch keine Erinnerung geschickt."}</p>
              <Feld label="Erinnerung per E-Mail an" name="an" typ="email" wert={r.gesendet_an ?? r.empfaenger.email ?? ""} />
              <Senden art="rahmen" vorab="Wird gesendet">{erinnerung.zuletzt ? "Noch einmal erinnern" : "Zahlungserinnerung senden"}</Senden>
            </Formular>
          ) : null}
        </Abschnitt>
        <Abschnitt titel="Positionen">
          <PositionenUebersicht positionen={r.positionen} />
        </Abschnitt>
      </div>

      <div>
        <Abschnitt titel="Versenden">
          <Formular aktion={versendenAktion.bind(null, r.id)} className="grid gap-2">
            <Feld label="Per E-Mail an" name="an" typ="email" wert={r.gesendet_an ?? r.empfaenger.email ?? ""} hilfe={r.gesendet_am ? `Gesendet ${datumZeit(r.gesendet_am)} an ${r.gesendet_an}` : "Noch nicht gesendet"} />
            <Senden art={r.gesendet_am ? "rahmen" : "dunkel"} vorab="Wird gesendet">{r.gesendet_am ? "Erneut senden" : "Senden"}</Senden>
          </Formular>
          {whatsapp ? <div className="mt-2 grid">{whatsapp}</div> : null}
        </Abschnitt>
        <Abschnitt titel="Angaben" flach>
          <Angaben
            zeilen={[
              ["Empfänger", [r.empfaenger.firma, r.empfaenger.name].filter(Boolean).join(", ")],
              ["Rechnungsdatum", datum(r.rechnungsdatum)],
              ["Fällig", r.storno_zu ? null : datum(r.faellig_am)],
              ["Berichtigt", r.korrektur_zu && bezuege.original ? verweis(bezuege.original) : null],
              ["Storno dazu", r.korrektur_zu && bezuege.stornoDesOriginals ? verweis(bezuege.stornoDesOriginals) : null],
              ["Grund", r.korrektur_zu ? r.korrektur_grund || "–" : null],
              ["Storniert", r.storno_zu && bezuege.original ? verweis(bezuege.original) : null],
              ["Storniert durch", r.status === "storniert" ? (bezuege.storno ? verweis(bezuege.storno) : "–") : null],
              ["Ersetzt durch", bezuege.korrektur && bezuege.korrektur.status !== "entwurf" ? verweis(bezuege.korrektur) : null],
              ["E-Rechnung", xrechnung ? `XRechnung, ${r.empfaenger.leitweg_id}` : "ZUGFeRD im PDF"],
              ["Termin", r.termin_id ? <Link href={basis === "/app/rechnungen" ? `/app/termine/${r.termin_id}` : `/admin/termine/${r.termin_id}`} className="underline">öffnen</Link> : null],
            ]}
          />
        </Abschnitt>
        {korrigierbar || (r.status !== "storniert" && !r.storno_zu) ? (
          <Abschnitt titel="Ändern" flach>
            <div className="liste">
              {korrigierbar && korrekturEntwurf ? (
                <Link href={`${basis}/${korrekturEntwurf.id}`} className="flex min-h-14 items-center justify-between gap-3 px-4 py-2 font-semibold hover:bg-papier">
                  Begonnene Korrektur bearbeiten <ZeilenPfeil />
                </Link>
              ) : korrigierbar ? (
                <Klappe id="korrigieren" titel="Rechnung korrigieren">
                  <Formular aktion={korrekturAktion.bind(null, r.id, basis)} className="grid gap-3 text-sm">
                    <p>
                      Es entsteht ein Entwurf mit allen Angaben. Beim Stellen wird diese Rechnung storniert und die neue Fassung als{" "}
                      <span className="zahlen">{fassungsNummer(r.nummer ?? "", Boolean(r.korrektur_zu), r.nummer ? [r.nummer] : [])}</span> gestellt.
                      {r.status === "bezahlt" ? " Die Zahlung wird verrechnet: Ist die neue Fassung teurer, bleibt der Unterschied offen." : ""}
                    </p>
                    <label className="block">
                      <span className="label">Grund (Pflicht, steht auf der Rechnung)</span>
                      <input name="grund" required minLength={3} maxLength={300} placeholder="z. B. falsche Anschrift" className="feld" />
                    </label>
                    <Senden art="rahmen" vorab="Entwurf wird angelegt">Korrektur beginnen</Senden>
                  </Formular>
                </Klappe>
              ) : null}
              {r.status !== "storniert" && !r.storno_zu ? (
                <Klappe id="stornieren" titel="Rechnung stornieren">
                  <Formular aktion={stornoAktion.bind(null, r.id, basis)} className="grid gap-3 text-sm">
                    <p>Es entsteht eine Stornorechnung mit eigener Nummer und negativen Beträgen. Die Originalrechnung bleibt erhalten, danach können Sie eine neue stellen.</p>
                    <Senden art="gefahr">Stornorechnung erstellen</Senden>
                  </Formular>
                </Klappe>
              ) : null}
              {r.status === "bezahlt" && !(r.storno_zu && !r.zahlungsart) ? (
                <Klappe id="unbezahlt" titel="Doch nicht bezahlt">
                  <Formular aktion={unbezahltAktion.bind(null, r.id)} className="grid gap-3 text-sm">
                    <p>Die Zahlung wird zurückgenommen, die Rechnung steht wieder unter „Offen“.</p>
                    <Senden art="gefahr" vorab="Wird zurückgesetzt">Zahlung zurücknehmen</Senden>
                  </Formular>
                </Klappe>
              ) : null}
            </div>
          </Abschnitt>
        ) : r.status === "bezahlt" && r.zahlungsart ? (
          // Erstattetes Storno: nur die Erstattung lässt sich zurücknehmen
          <Abschnitt titel="Ändern">
            <Formular aktion={unbezahltAktion.bind(null, r.id)} className="grid">
              <Senden art="gefahr" vorab="Wird zurückgesetzt">Erstattung zurücknehmen</Senden>
            </Formular>
          </Abschnitt>
        ) : null}
        {verlauf ? <Abschnitt titel="Verlauf">{verlauf}</Abschnitt> : null}
      </div>
    </div>
  );
}

/** Steht über dem Editor eines Korrekturentwurfs: was beim Stellen passiert. */
export function KorrekturHinweis({ k, basis }: { k: KorrekturStand; basis: "/admin/rechnungen" | "/app/rechnungen" }) {
  return (
    <div className="hinweis mb-6 grid gap-1">
      <p className="font-semibold">
        Korrektur zu Rechnung{" "}
        <Link href={`${basis}/${k.id}`} className="underline">
          {k.original}
        </Link>
        {k.datum ? ` vom ${datum(k.datum)}` : ""}
      </p>
      <p>Grund: {k.grund || "–"}</p>
      <p>
        Beim Stellen wird {k.original} storniert (Stornorechnung mit eigener Nummer), diese Fassung wird <span className="zahlen">{k.fassung}</span>.
        {k.bereits ? ` Auf ${k.original} sind schon ${euro(k.bereits)} bezahlt, das wird verrechnet.` : ""} Wer die Korrektur verwerfen will, löscht den Entwurf; {k.original} bleibt dann unverändert gültig.
      </p>
    </div>
  );
}
