import { TERMIN_TON } from "@/lib/status";
import Link from "@/components/ort-link";
import { notFound } from "next/navigation";
import { Ausblenden, Formular, Senden } from "@/components/admin/formular";
import { FahrzeugFelder, ScheinKasten } from "@/components/admin/fahrzeug-formular";
import { Historie, KmVerlauf } from "@/components/admin/fahrzeugakte";
import { Abschnitt, Angaben, Kacheln, Kopf, Marke, type Kachel } from "@/components/admin/ui";
import { Klappe } from "@/components/mobil/klappe";
import { Betrag, Zeile } from "@/components/mobil/teile";
import { DateiKnopf } from "@/components/mobil/datei-knopf";
import { zusatzAbhakenAktion } from "@/lib/aktionen/zusatz";
import { benutzerMitRecht } from "@/lib/auth";
import { fahrzeugakteLaden, ohnePreise } from "@/lib/fahrzeugakte/daten";
import { kmAktuell, kmImJahr } from "@/lib/fahrzeugakte/regeln";
import { ANTRIEBE, GETRIEBE, huText, KRAFTSTOFFE } from "@/lib/fahrzeug-daten";
import { datum, datumZeit, euro } from "@/lib/format";
import { fahrzeugTypen } from "@/lib/kunden";
import { darf } from "@/lib/rollen";
import { db } from "@/lib/supabase/admin";
import { STATUS_TEXT, type Termin } from "@/lib/termine";

export const metadata = { title: "Fahrzeugakte" };

/** Digitale Fahrzeugakte: was an diesem Auto gemacht wurde, was offen ist und was es gekostet hat. */
export default async function Fahrzeugakte({ params, searchParams }: { params: Promise<{ id: string }>; searchParams: Promise<{ bearbeiten?: string; schein?: string }> }) {
  const b = await benutzerMitRecht("kunden");
  const { id } = await params;
  const { bearbeiten, schein } = await searchParams;
  if (!/^[0-9a-f-]{36}$/i.test(id)) notFound();
  const roh = await fahrzeugakteLaden(id);
  if (!roh) notFound();
  const a = darf(b.rolle, "rechnungen") ? roh : ohnePreise(roh);
  const f = a.fahrzeug;
  // Adresse des Kunden nur hier (für „Fahrzeugschein anfordern“), sie gehört nicht in die gemeinsame Akte der Team-App
  const [typen, { data: kontakt }] = await Promise.all([fahrzeugTypen(), f.kunde ? db().from("kunden").select("email").eq("id", f.kunde.id).maybeSingle() : { data: null }]);
  // Die Akte lädt die ganze Zeile; das Formular braucht auch Felder, die ihr Typ nicht nennt (Schein, Marke, Modell)
  const zeile = f as unknown as Record<string, string | number | null>;
  const letzter = kmAktuell(a.km, f.km_stand);
  const jahr = kmImJahr(a.km);
  const kacheln: Kachel[] = [
    { titel: "Kilometerstand", wert: letzter ? `${letzter.km.toLocaleString("de-DE")} km` : "–", unter: letzter ? `${letzter.tag ? `am ${datum(letzter.tag)}` : "am Fahrzeug eingetragen"}${jahr ? `, ca. ${jahr.toLocaleString("de-DE")}/Jahr` : ""}` : "noch keiner" },
    { titel: "Arbeiten", wert: String(a.verlauf.length), unter: a.verlauf[0]?.tag ? `zuletzt ${datum(a.verlauf[0].tag)}` : "noch keine" },
    ...(a.kostenCent !== null ? [{ titel: "Gesamtkosten", wert: euro(a.kostenCent), unter: "inkl. MwSt." }] : []),
    { titel: "Zurückgestellt", wert: String(a.maengel.filter((m) => m.offen).length), unter: "abgelehnt oder offen" },
  ];
  const name = (liste: [string, string][], wert: string) => (wert ? (liste.find(([k]) => k === wert)?.[1] ?? "") : "");
  const angaben: [string, string][] = (
    [
      ["FIN", f.fin],
      ["HSN / TSN", [f.hsn, f.tsn].filter(Boolean).join(" / ")],
      ["Erstzulassung", f.erstzulassung],
      ["HU fällig", huText(f.hu_faellig ?? "")],
      ["Motor", [f.motorcode, f.leistung_kw ? `${f.leistung_kw} kW` : "", f.hubraum_ccm ? `${f.hubraum_ccm.toLocaleString("de-DE")} cm³` : ""].filter(Boolean).join(", ")],
      ["Kraftstoff", name(KRAFTSTOFFE, f.kraftstoff)],
      ["Getriebe", [name(GETRIEBE, f.getriebe), name(ANTRIEBE, f.antrieb)].filter(Boolean).join(", ")],
      ["Farbcode", f.farbcode],
      ["Öl", f.oel_spezifikation],
      ["Reifen", f.reifengroesse],
    ] as [string, string][]
  ).filter(([, w]) => w);
  return (
    <>
      <Kopf
        titel={f.kennzeichen}
        mehr={
          <>
            <DateiKnopf art="datei" href={`/admin/fahrzeuge/${f.id}/pdf`} className="knopf">Historie als PDF</DateiKnopf>
            {a.kostenCent !== null ? <DateiKnopf art="datei" href={`/admin/fahrzeuge/${f.id}/pdf?preise=1`} className="knopf">Historie mit Preisen</DateiKnopf> : null}
          </>
        }
        zurueck={f.kunde ? { href: `/admin/kunden/${f.kunde.id}`, text: "Kunde" } : { href: "/admin/kunden", text: "Kunden" }}
      >
        {f.kunde ? <Link href={`/admin/termine/neu?kunde=${f.kunde.id}&fz=${f.id}`} className="knopf knopf-rot">Termin eintragen</Link> : null}
      </Kopf>

      <Kacheln eintraege={kacheln} />

      <ul className="liste mb-6">
        <Zeile
          href={f.kunde ? `/admin/kunden/${f.kunde.id}` : undefined}
          titel={f.marke_modell || "Fahrzeug ohne Modell"}
          unter={f.kunde ? [f.kunde.name, f.kunde.firma].filter(Boolean).join(" · ") : "ohne Kunde"}
          pfeil={Boolean(f.kunde)}
          nutzung="Halter"
        />
      </ul>

      <div className="spalten">
        <Abschnitt titel="Reparaturen und Wartung">
          <Historie eintraege={a.verlauf} fotos={a.fotos} links />
        </Abschnitt>
        <div>
          <Abschnitt id="fahrzeugdaten" titel="Fahrzeugdaten" flach>
            <div className="grid gap-2">
              <ScheinKasten kundeId={f.kunde?.id ?? null} f={zeile} typen={typen} kundeEmail={kontakt?.email} offen={schein === "1"} />
              {angaben.length ? <Angaben zeilen={angaben} /> : null}
              <Klappe id="fahrzeugdaten-bearbeiten" titel={angaben.length ? "Ergänzen oder ändern" : "Fahrzeugdaten eintragen"} offen={bearbeiten === "1"}>
                <FahrzeugFelder kundeId={f.kunde?.id ?? null} f={zeile} typen={typen} />
              </Klappe>
            </div>
          </Abschnitt>
          <Abschnitt titel="Steht an" flach>
            <ul className="liste">
              {a.kommend.map((t) => (
                <Zeile key={t.id} href={`/admin/termine/${t.id}`} titel={t.leistung_name} unter={t.beginn ? datumZeit(t.beginn) : "noch ohne Termin"} rechts={<Marke ton={TERMIN_TON[t.status as Termin["status"]]}>{STATUS_TEXT[t.status as Termin["status"]]}</Marke>} />
              ))}
              {a.anstehend.map((x) => (
                <Zeile key={x.text} titel={<span className={x.faellig ? "text-rot" : ""}>{x.text}</span>} rechts={x.text.startsWith("HU") ? null : <span className="zahlen text-grau">{datum(x.tag)}</span>} />
              ))}
              {a.kommend.length || a.anstehend.length ? null : <li className="flex min-h-14 items-center px-4 text-grau">Nichts geplant.</li>}
            </ul>
          </Abschnitt>
          <Abschnitt titel="Festgestellte Mängel" flach>
            <ul className="liste">
              {a.maengel.map((m) => (
                <Ausblenden key={m.id} als="li">
                  <div className="grid content-center gap-2 px-4 py-2">
                    <div className="flex items-center justify-between gap-3">
                      <span className="min-w-0">
                        <Link href={`/admin/termine/${m.terminId}`} className="block truncate font-semibold hover:underline">{m.text}</Link>
                        <span className="zahlen block text-sm text-grau">
                          {datum(m.tag)}
                          {m.cent ? ` · ${euro(m.cent)}` : ""}
                        </span>
                      </span>
                      <Marke ton={m.offen ? "warnung" : m.stand === "behoben" ? "ok" : "hell"}>{m.stand}</Marke>
                    </div>
                    {m.offen && m.zusatzId ? (
                      <Formular aktion={zusatzAbhakenAktion.bind(null, m.zusatzId)}>
                        <Senden art="rahmen" className="w-full" vorab="Erledigt">Als erledigt abhaken</Senden>
                      </Formular>
                    ) : null}
                  </div>
                </Ausblenden>
              ))}
              {a.maengel.length ? null : <li className="flex min-h-14 items-center px-4 text-grau">Keine Mängel dokumentiert.</li>}
            </ul>
          </Abschnitt>
          <Abschnitt titel="Kilometerstand">
            <KmVerlauf punkte={a.km} />
          </Abschnitt>
          {a.kvs.length ? (
            <Abschnitt titel="Kostenvoranschläge" flach>
              <ul className="liste">
                {a.kvs.map((k) => (
                  <Zeile key={k.id} href={`/admin/kostenvoranschlaege/${k.id}`} titel={k.nummer} unter={`${datum(k.tag)} · ${k.stand}`} rechts={<Betrag betrag={k.cent} />} pfeil />
                ))}
              </ul>
            </Abschnitt>
          ) : null}
        </div>
      </div>
    </>
  );
}
