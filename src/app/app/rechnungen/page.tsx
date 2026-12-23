import Link from "@/components/ort-link";
import { Leer, Marke } from "@/components/admin/ui";
import { Aktionen } from "@/components/mobil/aktionen";
import { SuchKnopf } from "@/components/mobil/app-suche";
import { Betrag, Gruppe, Inhalt, Karte, MobilKopf, MobilReiter, Zeile } from "@/components/mobil/teile";
import { benutzerMitRecht } from "@/lib/auth";
import { datum, euro } from "@/lib/format";
import { offenerBetrag } from "@/lib/rechnung/korrektur";
import type { Rechnung } from "@/lib/rechnung/rechnungen";
import { db } from "@/lib/supabase/admin";
import { alle } from "@/lib/supabase/seiten";
import { berlinDatum } from "@/lib/zeit";

export const metadata = { title: "Rechnungen" };

const empfaenger = (r: Rechnung) => r.empfaenger?.firma || r.empfaenger?.name || "ohne Empfänger";

export default async function AppRechnungen() {
  await benutzerMitRecht("rechnungen");
  const [entwuerfe, gestellt, { count: kvOffen }] = await Promise.all([
    // „*“: bereits_bezahlt_cent (Korrektur) gibt es erst nach der Migration „rechnung_korrigieren“. Seitenweise und
    // ohne Grenze: Mit den 100 neuesten fehlten gerade die ältesten offenen, und die Summe oben war zu klein.
    alle<Rechnung>((von, bis) => db().from("rechnungen").select("*").eq("status", "entwurf").order("erstellt_am", { ascending: false }).order("id").range(von, bis)),
    alle<Rechnung>((von, bis) => db().from("rechnungen").select("*").eq("status", "gestellt").order("faellig_am").order("id").range(von, bis)),
    db().from("kostenvoranschlaege").select("id", { count: "exact", head: true }).eq("status", "angenommen").is("rechnung_id", null).is("archiviert_am", null),
  ]);
  const heute = berlinDatum();
  // Entwürfe und gestellte Rechnungen getrennt: Ein Entwurf ist noch keine Rechnung (keine Nummer, nicht
  // gebucht, frei änderbar) und gehört nicht in die Summe der offenen Beträge. Ebenso, was an Kunden zurückgeht.
  const offen = gestellt.filter((r) => !r.storno_zu && offenerBetrag(r) > 0);
  const erstatten = gestellt.filter((r) => r.storno_zu || offenerBetrag(r) < 0);
  const zeile = (r: Rechnung, unter: (string | null | undefined)[], betrag: number, marke: React.ReactNode) => (
    <Zeile key={r.id} href={`/app/rechnungen/${r.id}`} titel={empfaenger(r)} unter={unter.filter(Boolean).join(" · ")} rechts={<Betrag betrag={betrag}>{marke}</Betrag>} />
  );
  return (
    <>
      <MobilKopf
        titel="Rechnungen"
        aktion={<SuchKnopf />}
        band={<MobilReiter aktiv="/app/rechnungen" eintraege={[{ href: "/app/rechnungen", text: "Rechnungen" }, { href: "/app/kostenvoranschlaege", text: "Kostenvoranschläge", anzahl: kvOffen ?? 0 }]} />}
      />
      <Inhalt>
        <Aktionen
          mehr={
            <>
              <Link href="/app/rechnungen/alle?status=alle" className="knopf">Alle Rechnungen</Link>
              <Link href="/app/rechnungen/alle?status=gestellt" className="knopf">Mehrere bearbeiten, Export</Link>
            </>
          }
        >
          <Link href="/app/rechnungen/neu" className="knopf knopf-rot">Neue Rechnung</Link>
        </Aktionen>
        {entwuerfe.length ? (
          <Gruppe titel="Entwürfe" anzahl={entwuerfe.length}>
            <ul className="liste">{entwuerfe.map((r) => zeile(r, [r.fahrzeug?.kennzeichen, `angelegt ${datum(r.erstellt_am)}`], r.summe_brutto_cent, <Marke ton="hell">Entwurf</Marke>))}</ul>
          </Gruppe>
        ) : null}
        <Gruppe titel="Offen" anzahl={offen.length} rechts={<Link href="/app/rechnungen/alle?status=alle" className="zahlen">{euro(offen.reduce((s, r) => s + offenerBetrag(r), 0))} · alle</Link>}>
          {offen.length ? (
            <ul className="liste">
              {offen.map((r) =>
                zeile(r, [r.nummer, r.faellig_am ? `fällig ${datum(r.faellig_am)}` : r.fahrzeug?.kennzeichen], offenerBetrag(r), r.faellig_am && r.faellig_am < heute ? <Marke ton="rot">überfällig</Marke> : <Marke ton="warnung">offen</Marke>),
              )}
            </ul>
          ) : (
            <Karte>
              <Leer>Keine offenen Rechnungen.</Leer>
            </Karte>
          )}
        </Gruppe>
        {erstatten.length ? (
          <Gruppe titel="Zu erstatten" anzahl={erstatten.length}>
            <ul className="liste">{erstatten.map((r) => zeile(r, [r.nummer, r.fahrzeug?.kennzeichen], Math.abs(offenerBetrag(r)), <Marke>erstatten</Marke>))}</ul>
          </Gruppe>
        ) : null}
      </Inhalt>
    </>
  );
}
