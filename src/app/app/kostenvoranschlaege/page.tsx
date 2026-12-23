import Link from "@/components/ort-link";
import { Hinweis, Leer, Marke } from "@/components/admin/ui";
import { Aktionen } from "@/components/mobil/aktionen";
import { SuchKnopf } from "@/components/mobil/app-suche";
import { Betrag, Gruppe, Inhalt, Karte, MobilKopf, MobilReiter, Zeile } from "@/components/mobil/teile";
import { benutzerMitRecht } from "@/lib/auth";
import { datum } from "@/lib/format";
import { kvStatusText, kvTon, type Kostenvoranschlag } from "@/lib/rechnung/kostenvoranschlaege";
import { db } from "@/lib/supabase/admin";

export const metadata = { title: "Kostenvoranschläge" };

export default async function AppKostenvoranschlaege() {
  await benutzerMitRecht("rechnungen");
  // Abgelehnte und schon abgerechnete stehen unter „Alle Kostenvoranschläge“; hier zählt, was noch offen ist.
  const { data } = await db()
    .from("kostenvoranschlaege")
    .select("id, nummer, status, gueltig_bis, summe_brutto_cent, empfaenger, fahrzeug, rechnung_id, erstellt_am")
    .in("status", ["entwurf", "offen", "angenommen"])
    .is("rechnung_id", null)
    .is("archiviert_am", null)
    .order("erstellt_am", { ascending: false })
    .limit(100);
  const liste = (data ?? []) as Kostenvoranschlag[];
  const angenommen = liste.filter((k) => k.status === "angenommen").length;
  return (
    <>
      <MobilKopf
        titel="Kostenvoranschläge"
        aktion={<SuchKnopf />}
        band={<MobilReiter aktiv="/app/kostenvoranschlaege" eintraege={[{ href: "/app/rechnungen", text: "Rechnungen" }, { href: "/app/kostenvoranschlaege", text: "Kostenvoranschläge", anzahl: angenommen }]} />}
      />
      <Inhalt>
        <Aktionen mehr={<Link href="/app/kostenvoranschlaege/alle?status=alle" className="knopf">Alle Kostenvoranschläge</Link>}>
          <Link href="/app/kostenvoranschlaege/neu" className="knopf knopf-rot">Neuer Kostenvoranschlag</Link>
        </Aktionen>
        {angenommen ? <Hinweis href="/app/kostenvoranschlaege/alle?status=angenommen">{angenommen === 1 ? "1 angenommen, noch ohne Rechnung" : `${angenommen} angenommen, noch ohne Rechnung`}</Hinweis> : null}
        <Gruppe titel="Offen" anzahl={liste.length} rechts={<Link href="/app/kostenvoranschlaege/alle?status=alle">alle</Link>}>
          {liste.length ? (
            <ul className="liste">
              {liste.map((k) => (
                <Zeile
                  key={k.id}
                  href={`/app/kostenvoranschlaege/${k.id}`}
                  titel={k.empfaenger?.firma || k.empfaenger?.name || "ohne Empfänger"}
                  unter={[k.nummer ?? "Entwurf", k.gueltig_bis && k.status === "offen" ? `bis ${datum(k.gueltig_bis)}` : k.fahrzeug?.kennzeichen].filter(Boolean).join(" · ")}
                  rechts={
                    <Betrag betrag={k.summe_brutto_cent}>
                      <Marke ton={kvTon(k)}>{kvStatusText(k)}</Marke>
                    </Betrag>
                  }
                />
              ))}
            </ul>
          ) : (
            <Karte>
              <Leer>Keine offenen Kostenvoranschläge.</Leer>
            </Karte>
          )}
        </Gruppe>
      </Inhalt>
    </>
  );
}
