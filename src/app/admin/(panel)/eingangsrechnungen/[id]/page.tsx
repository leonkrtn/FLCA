import Link from "@/components/ort-link";
import { notFound } from "next/navigation";
import { Formular, Senden } from "@/components/admin/formular";
import { Abschnitt, Feld, Kopf, Marke } from "@/components/admin/ui";
import { DateiKnopf } from "@/components/mobil/datei-knopf";
import { ErFormular } from "@/components/geraete/er-formular";
import { eingangsrechnungBezahlt, eingangsrechnungLoeschen } from "@/lib/aktionen/eingangsrechnungen";
import { benutzerMitRecht } from "@/lib/auth";
import { datum, euro } from "@/lib/format";
import { type Eingangsrechnung, erNummer, type ErPositionZeile, geraeteListe, partnerAuswahl, signiert } from "@/lib/geraete/daten";
import { erStand } from "@/lib/geraete/regeln";
import { db } from "@/lib/supabase/admin";
import { berlinDatum } from "@/lib/zeit";

export const metadata = { title: "Eingangsrechnung" };

export default async function Eingangsrechnung({ params }: { params: Promise<{ id: string }> }) {
  await benutzerMitRecht("rechnungen");
  const { id } = await params;
  if (!/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(id)) notFound();
  const { data } = await db().from("eingangsrechnungen").select("*, partner:partner(id, name), positionen:eingangsrechnung_positionen(*)").eq("id", id).maybeSingle();
  if (!data) notFound();
  const r = data as Eingangsrechnung & { partner: { id: string; name: string } | null; positionen: ErPositionZeile[] };
  const heute = berlinDatum();
  const [partner, { geraete }, links] = await Promise.all([partnerAuswahl(), geraeteListe(), signiert([r.pdf_pfad])]);
  const st = erStand(r, heute);
  const vorschau = r.pdf_pfad ? links.get(r.pdf_pfad) : null;
  const istPdf = r.pdf_pfad?.endsWith(".pdf");
  return (
    <>
      <Kopf
        titel={`${erNummer(r.nummer)}${r.partner ? ` · ${r.partner.name}` : ""}`}
        zurueck={{ href: "/admin/eingangsrechnungen", text: "Eingangsrechnungen" }}
        unter={
          <span className="flex flex-wrap items-center gap-2">
            <span className="zahlen">
              {datum(r.rechnungsdatum)}
              {r.rechnungsnummer ? ` · Nr. ${r.rechnungsnummer}` : ""} · {euro(r.summe_brutto_cent)}
            </span>
            <Marke ton={st === "bezahlt" ? "ok" : st === "ueberfaellig" ? "rot" : "warnung"}>{st === "bezahlt" ? `bezahlt ${datum(r.bezahlt_am)}` : st === "ueberfaellig" ? `überfällig seit ${datum(r.faellig_am)}` : `fällig ${datum(r.faellig_am)}`}</Marke>
          </span>
        }
      >
        {r.pdf_pfad ? (
          <DateiKnopf art="datei" href={`/admin/eingangsrechnungen/${r.id}/beleg`} className="knopf knopf-rahmen">
            Beleg öffnen
          </DateiKnopf>
        ) : null}
        {r.partner ? (
          <Link href={`/admin/partner/${r.partner.id}`} className="knopf knopf-rahmen">
            Partner
          </Link>
        ) : null}
      </Kopf>
      <div className={`grid gap-x-8 ${vorschau ? "2xl:grid-cols-[minmax(0,1fr)_minmax(0,0.8fr)]" : ""}`}>
        <div className="min-w-0">
          {!r.bezahlt_am ? (
            <Abschnitt titel="Bezahlt">
              <Formular aktion={eingangsrechnungBezahlt.bind(null, r.id)} className="flex flex-wrap items-end gap-3">
                <Feld label="Am" name="bezahlt_am" typ="date" wert={heute} />
                <Senden vorab="Bezahlt">Als bezahlt eintragen</Senden>
              </Formular>
            </Abschnitt>
          ) : (
            <Abschnitt titel="Bezahlt">
              <Formular aktion={eingangsrechnungBezahlt.bind(null, r.id)} className="flex flex-wrap items-center gap-3">
                <input type="hidden" name="offen" value="1" />
                <span>am {datum(r.bezahlt_am)}</span>
                <Senden art="rahmen" klein vorab="Offen">
                  Doch noch offen
                </Senden>
              </Formular>
            </Abschnitt>
          )}
          <Abschnitt titel="Rechnung">
            <ErFormular r={r} positionen={[...r.positionen].sort((a, b) => a.sortierung - b.sortierung)} partner={partner.filter((p) => p.aktiv || p.id === r.partner_id)} geraete={geraete.filter((g) => !g.abgang_am || r.positionen.some((p) => p.geraet_id === g.id))} />
          </Abschnitt>
          <Abschnitt titel="Löschen">
            <p className="mb-3 text-sm text-grau">Nur für Fehleingaben. Ging der Monat schon an den Steuerberater, dort ebenfalls korrigieren.</p>
            <Formular aktion={eingangsrechnungLoeschen.bind(null, r.id)} bestaetigen={`${erNummer(r.nummer)} mit Beleg endgültig löschen?`}>
              <Senden art="rahmen" klein>
                Endgültig löschen
              </Senden>
            </Formular>
          </Abschnitt>
        </div>
        {vorschau ? (
          <div className="hidden 2xl:block">
            <div className="sticky top-[calc(var(--kopf)+1.5rem)] h-[calc(100dvh-var(--kopf)-3rem)] overflow-hidden rounded-lg bg-weiss">
              {istPdf ? (
                <iframe src={vorschau} title="Beleg" className="size-full" />
              ) : (
                // eslint-disable-next-line @next/next/no-img-element
                <img src={vorschau} alt="Beleg" className="size-full object-contain" />
              )}
            </div>
          </div>
        ) : null}
      </div>
    </>
  );
}
