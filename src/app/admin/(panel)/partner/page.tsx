import { Suchfeld } from "@/components/admin/suchfeld";
import { AuswahlFeld } from "@/components/auswahl-feld";
import Link from "@/components/ort-link";
import { Formular, Senden } from "@/components/admin/formular";
import { Abschnitt, Kasten, Kopf, Leer, Marke, Tabelle } from "@/components/admin/ui";
import { PartnerFelder } from "@/components/geraete/partner-felder";
import { partnerAnlegen } from "@/lib/aktionen/partner";
import { benutzerMitRecht } from "@/lib/auth";
import type { Partner } from "@/lib/geraete/daten";
import { PARTNER_ROLLEN, type PartnerRolle } from "@/lib/geraete/regeln";
import { dbRoh } from "@/lib/supabase/admin";

export const metadata = { title: "Partner" };

export default async function PartnerListe({ searchParams }: { searchParams: Promise<{ q?: string; rolle?: string; neu?: string; inaktiv?: string; zurueck?: string }> }) {
  await benutzerMitRecht("geraete");
  const sp = await searchParams;
  const { data, error } = await dbRoh().from("partner").select("*").order("name");
  if (error) {
    return (
      <>
        <Kopf titel="Partner" />
        <Abschnitt titel="Noch nicht eingerichtet">
          <p>Bitte im Supabase SQL-Editor die Migration <span className="font-semibold">20261208100000_geraete.sql</span> ausführen.</p>
        </Abschnitt>
      </>
    );
  }
  const q = (sp.q ?? "").trim().toLowerCase();
  const liste = ((data ?? []) as Partner[])
    .filter((p) => (sp.inaktiv ? !p.aktiv : p.aktiv))
    .filter((p) => !sp.rolle || p.rollen.includes(sp.rolle))
    .filter((p) => !q || [p.name, p.ort, p.email, p.kundennummer, p.telefon].some((x) => x.toLowerCase().includes(q)));
  const zurueck = sp.zurueck?.startsWith("/admin/") ? sp.zurueck : "";
  return (
    <>
      <Kopf titel="Partner">
        <Link href="/admin/partner?neu=1" className="knopf knopf-rot">
          Partner anlegen
        </Link>
      </Kopf>
      {sp.neu ? (
        <Abschnitt titel="Partner anlegen" aktion={<Link href={zurueck || "/admin/partner"} className="text-sm text-grau underline">abbrechen</Link>}>
          <Formular aktion={partnerAnlegen} className="hauptsache grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
            {zurueck ? <input type="hidden" name="zurueck" value={zurueck} /> : null}
            <PartnerFelder />
            <div className="sm:col-span-2 lg:col-span-4">
              <Senden art="rot" vorab="Angelegt">Anlegen</Senden>
            </div>
          </Formular>
        </Abschnitt>
      ) : null}
      <Suchfeld wert={sp.q} text="Name, Ort, Kundennummer" className="mb-4" versteckt={{ inaktiv: sp.inaktiv }}>
        <AuswahlFeld name="rolle" defaultValue={sp.rolle ?? ""} className="feld md:w-56" aria-label="Rolle">
          <option value="">Alle Rollen</option>
          {Object.entries(PARTNER_ROLLEN).map(([k, t]) => (
            <option key={k} value={k}>
              {t}
            </option>
          ))}
        </AuswahlFeld>
      </Suchfeld>
      {liste.length ? (
          <div className="kasten karte bg-weiss p-4 md:p-5">
            <Tabelle liste breiten={[24, 20, 17, 24, 15]} kopf={["Firma", "Rolle", "Telefon", "E-Mail", "Ort"]}>
              {liste.map((p) => (
                <tr key={p.id} className="hover:bg-papier">
                  <td>
                    <Link href={`/admin/partner/${p.id}`} className="font-semibold hover:underline">
                      {p.name}
                    </Link>
                  </td>
                  <td>
                    <span className="flex flex-wrap gap-1">
                      {p.rollen.filter((r) => r in PARTNER_ROLLEN).map((r) => (
                        <Marke key={r} ton="neutral">
                          {PARTNER_ROLLEN[r as PartnerRolle]}
                        </Marke>
                      ))}
                    </span>
                  </td>
                  <td className="zahlen whitespace-nowrap">{p.hotline || p.telefon}</td>
                  <td>{p.email}</td>
                  <td>{p.ort}</td>
                </tr>
              ))}
            </Tabelle>
          </div>
      ) : (
        <Kasten><Leer>{data?.length ? "Kein Partner zu diesem Filter." : "Noch keine Partner. Oben rechts „Partner anlegen“."}</Leer></Kasten>
      )}
      <p className="mt-4 text-sm">
        <Link href={sp.inaktiv ? "/admin/partner" : "/admin/partner?inaktiv=1"} className="text-grau underline">
          {sp.inaktiv ? "Aktive zeigen" : "Nicht mehr aktive zeigen"}
        </Link>
      </p>
    </>
  );
}
