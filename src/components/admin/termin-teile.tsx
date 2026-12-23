import Link from "@/components/ort-link";
import { Absenden, Formular, Senden } from "@/components/admin/formular";
import { Auswahl } from "@/components/admin/ui";
import { DateiKnopf } from "@/components/mobil/datei-knopf";
import { rechnungAusTermin, rechnungLoesen, rechnungVerknuepfen } from "@/lib/aktionen/termine";
import { datum, datumZeit, euro, preis } from "@/lib/format";
import { RECHNUNG_STATUS } from "@/lib/rechnung/rechnungen";
import type { freieRechnungen, terminZusatz } from "@/lib/termin-daten";
import type { Termin } from "@/lib/termine";
import type { zahlungZumTermin } from "@/lib/zahlung/daten";
import { ZAHLUNG_TEXT } from "@/lib/zahlung/regeln";

/** Teile der Terminseite, die Verwaltung und Werkstatt-App gleich zeigen. */

type Zusatz = Awaited<ReturnType<typeof terminZusatz>>;

/** Am Tag der Anfrage festgehaltene Angebotspreise; die Rechnung zum Termin nimmt diese. `namen`: Leistung → Name. */
export function AngebotPreise({ preise, namen }: { preise: Termin["angebot_preise"]; namen: Record<string, string> }) {
  return Object.entries(preise ?? {}).map(([lid, a]) => (
    <span key={lid} className="block">
      {a.titel} {a.rabatt}
      <span className="tabular-nums text-grau">
        {" "}
        · {namen[lid] ?? "Leistung"}
        {a.cent !== null && a.listen_cent !== null ? ` ${preis(a.cent)} statt ${preis(a.listen_cent)}` : ""}
      </span>
    </span>
  ));
}

export function AnzahlungStand({ z }: { z: NonNullable<Awaited<ReturnType<typeof zahlungZumTermin>>> }) {
  return (
    <>
      <span className="tabular-nums">{euro(z.betrag_cent ?? z.anzahlung_cent)}</span> · {ZAHLUNG_TEXT[z.status]}
      {z.art === "voll" ? " (voller Betrag vorab)" : ""}
      {z.status === "offen" && z.faellig_bis ? <span className="text-grau"> · bis {datumZeit(z.faellig_bis)}</span> : null}
    </>
  );
}

/** Fotos vom Fahrzeug ohne die Vorschäden (die stehen bei der Annahme). */
export function TerminFotos({ fotos }: { fotos: Zusatz["fotos"] }) {
  const liste = fotos.filter((f) => f.art !== "vorschaden");
  if (!liste.length) return null;
  return (
    <div className="grid grid-cols-3 gap-2 sm:grid-cols-4">
      {liste.map((f) => (
        <DateiKnopf key={f.id} art="datei" href={f.url} className="block aspect-square overflow-hidden bg-boden">
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src={f.url} alt={f.notiz || "Foto vom Fahrzeug"} className="size-full object-cover" loading="lazy" />
        </DateiKnopf>
      ))}
    </div>
  );
}

export function TerminVerlauf({ t, verlauf }: { t: Pick<Termin, "erstellt_am" | "quelle">; verlauf: Zusatz["verlauf"] }) {
  return (
    <ul className="space-y-2 text-sm">
      {verlauf.map((v, i) => (
        <li key={i} className="flex gap-4">
          <span className="zahlen shrink-0 text-grau">{datumZeit(v.erstellt_am)}</span>
          <span className="min-w-0">
            {v.text}
            {v.profil?.name ? <span className="text-grau"> · {v.profil.name}</span> : null}
          </span>
        </li>
      ))}
      <li className="flex gap-4">
        <span className="zahlen shrink-0 text-grau">{datumZeit(t.erstellt_am)}</span>
        <span>{t.quelle === "website" ? "Anfrage über die Website" : "Angelegt"}</span>
      </li>
    </ul>
  );
}

/** Rechnungen zum Termin: Entwurf bearbeiten, Verknüpfung lösen, neu erstellen oder eine vorhandene verknüpfen. */
export function TerminRechnungen({
  t,
  rechnungen,
  frei,
  mitRechnungen,
  basis,
}: {
  t: Pick<Termin, "id" | "kunde">;
  rechnungen: Zusatz["rechnungen"];
  frei: Awaited<ReturnType<typeof freieRechnungen>>;
  mitRechnungen: boolean;
  basis: "/admin/rechnungen" | "/app/rechnungen";
}) {
  const entwurf = rechnungen.find((r) => r.status === "entwurf" && !r.storno_zu);
  return (
    <>
      {rechnungen.length ? (
        <ul className="-mx-4 mb-4 divide-y divide-linie md:-mx-5">
          {rechnungen.map((r) => (
            <li key={r.id} className="flex min-h-12 items-center gap-2 px-4 md:px-5">
              <Link href={`${basis}/${r.id}`} className="flex min-w-0 flex-1 justify-between gap-2 min-h-12 items-center font-semibold hover:underline">
                <span className="min-w-0">{r.nummer ? <>{r.nummer} <span className="font-normal text-grau">· {r.storno_zu ? "Storno" : RECHNUNG_STATUS[r.status as keyof typeof RECHNUNG_STATUS]}</span></> : "Entwurf"}</span>
                <span className="zahlen">{euro(r.summe_brutto_cent)}</span>
              </Link>
              {/* Stornorechnungen hängen an ihrem Original und gehen mit ihm */}
              {mitRechnungen && !r.storno_zu ? (
                <form action={rechnungLoesen.bind(null, t.id, r.id)}>
                  <Absenden className="text-xs text-grau min-h-11 px-1 underline hover:text-tinte" title="Verknüpfung mit dem Termin lösen, die Rechnung bleibt">
                    lösen
                  </Absenden>
                </form>
              ) : null}
            </li>
          ))}
        </ul>
      ) : null}
      {entwurf ? (
        <Link href={`${basis}/${entwurf.id}`} className="knopf knopf-dunkel w-full">
          Rechnungsentwurf bearbeiten
        </Link>
      ) : null}
      {!rechnungen.some((r) => r.status !== "storniert" && !r.storno_zu) ? (
        <form action={rechnungAusTermin.bind(null, t.id, basis)}>
          <Senden className="w-full">Rechnung erstellen</Senden>
          <p className="mt-2 text-sm text-grau">Entsteht sonst von selbst, wenn die Werkstatt fertig meldet.</p>
        </form>
      ) : null}
      {frei.length ? (
        <Formular aktion={rechnungVerknuepfen.bind(null, t.id)} className="mt-4 grid gap-2">
          <Auswahl
            label={t.kunde ? `Vorhandene Rechnung von ${t.kunde.name}` : "Vorhandene Rechnung"}
            name="rechnung"
            leer="bitte wählen"
            optionen={frei.map((r) => [
              r.id,
              [r.nummer ?? `Entwurf vom ${datum(r.erstellt_am)}`, euro(r.summe_brutto_cent), RECHNUNG_STATUS[r.status as keyof typeof RECHNUNG_STATUS], t.kunde ? "" : r.empfaenger?.firma || r.empfaenger?.name]
                .filter(Boolean)
                .join(" · "),
            ])}
          />
          <Senden art="rahmen" vorab="Verknüpft">Mit Termin verknüpfen</Senden>
        </Formular>
      ) : null}
    </>
  );
}
