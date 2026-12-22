import Link from "@/components/ort-link";
import { Formular, Senden } from "@/components/admin/formular";
import { Kopf, Leer, Reiter, Tabelle } from "@/components/admin/ui";
import { scheinAnfordernAktion } from "@/lib/aktionen/kunden";
import { benutzerMitRecht } from "@/lib/auth";
import { fehlendeAngaben } from "@/lib/fahrzeug-daten";
import { datum } from "@/lib/format";
import { db, dbRoh } from "@/lib/supabase/admin";

export const metadata = { title: "Fahrzeugdaten fehlen" };

type Zeile = {
  id: string;
  kennzeichen: string;
  marke_modell: string;
  hsn: string;
  tsn: string;
  fin: string;
  motorcode: string;
  schein_pfad: string | null;
  schein_am: string | null;
  schein_angefragt_am: string | null;
  kunde: { id: string; name: string; email: string } | null;
};

/**
 * Fahrzeuge in der Kartei, denen Angaben aus dem Fahrzeugschein fehlen (HSN, TSN, FIN, Motorkennbuchstaben).
 * „Schein liegt vor“ zuerst: dort muss nur noch abgetippt werden. Kunden bekommen nie automatisch eine Mail,
 * nur über „Anfordern“ (Wunsch des Betreibers).
 */
export default async function FahrzeugdatenSeite({ searchParams }: { searchParams: Promise<{ ansicht?: string }> }) {
  await benutzerMitRecht("kunden");
  const { ansicht = "schein" } = await searchParams;
  // Ohne die Migration „kundenkonto“ fehlen die Spalten: dann ein Hinweis statt einer Fehlerseite.
  const probe = await dbRoh().from("fahrzeuge").select("motorcode").limit(1);
  if (probe.error) {
    return (
      <>
        <Kopf titel="Fahrzeugdaten fehlen" />
        <p className="bg-kreide px-4 py-3 text-sm">Die neuen Fahrzeugfelder fehlen noch in der Datenbank. Bitte die Migration „kundenkonto“ im SQL-Editor von Supabase ausführen.</p>
      </>
    );
  }
  const { data } = await db()
    .from("fahrzeuge")
    .select("id, kennzeichen, marke_modell, hsn, tsn, fin, motorcode, schein_pfad, schein_am, schein_angefragt_am, kunde:kunden!inner(id, name, email, in_kartei)")
    .eq("kunde.in_kartei", true)
    .order("schein_am", { ascending: false, nullsFirst: false })
    .order("aktualisiert_am", { ascending: false })
    .limit(1000);
  const alle = ((data ?? []) as unknown as Zeile[]).filter((f) => fehlendeAngaben(f).length);
  const mitSchein = alle.filter((f) => f.schein_pfad);
  const liste = ansicht === "schein" ? mitSchein : alle;
  return (
    <>
      <Kopf titel="Fahrzeugdaten fehlen" unter="Fehlende Angaben sperren nichts. Bei der Online-Buchung fragt die Website nach dem Fahrzeugschein." />
      <Reiter
        aktiv={ansicht === "schein" ? "/admin/fahrzeugdaten" : "/admin/fahrzeugdaten?ansicht=alle"}
        eintraege={[
          { href: "/admin/fahrzeugdaten", text: "Schein liegt vor", anzahl: mitSchein.length },
          { href: "/admin/fahrzeugdaten?ansicht=alle", text: "Alle", anzahl: alle.length },
        ]}
      />
      {liste.length ? (
        <div className="bg-weiss p-4 md:p-6">
          <Tabelle liste kopf={["Fahrzeug", "Kunde", { text: "Es fehlt", vor: "Es fehlt:" }, { text: "Fahrzeugschein", vor: "Fahrzeugschein:" }, ""]}>
            {liste.map((f) => (
              <tr key={f.id}>
                <td>
                  <Link href={`/admin/fahrzeuge/${f.id}?bearbeiten=1#fahrzeugdaten`} className="zahlen font-semibold hover:underline">{f.kennzeichen}</Link>
                  {f.marke_modell ? <span className="block text-grau">{f.marke_modell}</span> : null}
                </td>
                <td>{f.kunde ? <Link href={`/admin/kunden/${f.kunde.id}`} className="hover:underline">{f.kunde.name}</Link> : null}</td>
                <td>{fehlendeAngaben(f).join(", ")}</td>
                <td className="whitespace-nowrap">
                  {f.schein_pfad ? (
                    <Link href={`/admin/fahrzeuge/${f.id}?schein=1`} className="font-semibold hover:underline">
                      liegt vor ({datum(f.schein_am ?? "")})
                    </Link>
                  ) : f.schein_angefragt_am ? (
                    <span className="text-grau">angefragt am {datum(f.schein_angefragt_am)}</span>
                  ) : (
                    <span className="text-grau">fehlt</span>
                  )}
                </td>
                <td className="text-right">
                  {f.schein_pfad ? (
                    <Link href={`/admin/fahrzeuge/${f.id}?schein=1`} data-nutzung="Schein nachtragen" className="knopf knopf-dunkel knopf-klein">Nachtragen</Link>
                  ) : f.kunde?.email ? (
                    <Formular aktion={scheinAnfordernAktion.bind(null, f.id)}>
                      <Senden art="rahmen" klein vorab="Gesendet">
                        Anfordern
                      </Senden>
                    </Formular>
                  ) : null}
                </td>
              </tr>
            ))}
          </Tabelle>
        </div>
      ) : (
        <Leer>{ansicht === "schein" ? "Kein Fahrzeugschein wartet aufs Abtippen." : "Bei allen Fahrzeugen sind die Angaben vollständig."}</Leer>
      )}
    </>
  );
}
