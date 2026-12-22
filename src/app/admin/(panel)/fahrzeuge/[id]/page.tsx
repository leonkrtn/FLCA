import Link from "@/components/ort-link";
import { notFound } from "next/navigation";
import { Ausblenden, Formular, Senden } from "@/components/admin/formular";
import { FahrzeugFelder, ScheinKasten } from "@/components/admin/fahrzeug-formular";
import { Historie, KmVerlauf } from "@/components/admin/fahrzeugakte";
import { Abschnitt, Kopf, Marke } from "@/components/admin/ui";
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
  const kennzahlen: [string, React.ReactNode, string?][] = [
    ["Kilometerstand", letzter ? `${letzter.km.toLocaleString("de-DE")} km` : "–", letzter ? `${letzter.tag ? `am ${datum(letzter.tag)}` : "am Fahrzeug eingetragen"}${jahr ? `, etwa ${jahr.toLocaleString("de-DE")} im Jahr` : ""}` : undefined],
    ["Arbeiten", String(a.verlauf.length), a.verlauf[0]?.tag ? `zuletzt ${datum(a.verlauf[0].tag)}` : undefined],
    ...(a.kostenCent !== null ? [["Gesamtkosten", euro(a.kostenCent), "alle Rechnungen, inkl. MwSt."] as [string, string, string]] : []),
    ["Zurückgestellt", String(a.maengel.filter((m) => m.offen).length), "vom Kunden abgelehnt oder offen"],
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
  // Zu dritt passen die Knöpfe am Handy nicht in eine Zeile, dann stehen die beiden PDFs hinter „•••“
  const pdfsImBlatt = Boolean(f.kunde) && a.kostenCent !== null;
  const pdfs = (
    <>
      <DateiKnopf art="datei" href={`/admin/fahrzeuge/${f.id}/pdf`} className="knopf knopf-rahmen knopf-klein">Historie als PDF</DateiKnopf>
      {a.kostenCent !== null ? <DateiKnopf art="datei" href={`/admin/fahrzeuge/${f.id}/pdf?preise=1`} className="knopf knopf-rahmen knopf-klein">PDF mit Preisen</DateiKnopf> : null}
    </>
  );
  return (
    <>
      <Kopf
        titel={f.kennzeichen}
        unter={[f.marke_modell, f.kunde ? (f.kunde.firma ? `${f.kunde.name} · ${f.kunde.firma}` : f.kunde.name) : "ohne Kunde"].filter(Boolean).join(" · ")}
        mehr={pdfsImBlatt ? pdfs : null}
        zurueck={f.kunde ? { href: `/admin/kunden/${f.kunde.id}`, text: "Kunde" } : { href: "/admin/kunden", text: "Kunden" }}
      >
        {f.kunde ? <Link href={`/admin/termine/neu?kunde=${f.kunde.id}&fz=${f.id}`} className="knopf knopf-rahmen knopf-klein">Termin eintragen</Link> : null}
        {pdfsImBlatt ? null : pdfs}
      </Kopf>

      <dl className="mb-8 grid grid-cols-2 gap-px bg-linie md:grid-cols-4">
        {kennzahlen.map(([t, v, unter]) => (
          <div key={t} className="bg-weiss px-4 py-3 md:px-6">
            <dt className="text-sm text-grau">{t}</dt>
            <dd className="zahlen mt-0.5 truncate text-lg font-semibold">{v}</dd>
            {unter ? <dd className="text-sm text-grau">{unter}</dd> : null}
          </div>
        ))}
      </dl>

      <div className="grid gap-x-8 lg:grid-cols-[minmax(0,7fr)_minmax(0,5fr)]">
        <Abschnitt titel="Reparaturen und Wartung" className="min-w-0 self-start">
          <Historie eintraege={a.verlauf} fotos={a.fotos} links />
        </Abschnitt>
        <div className="min-w-0">
          <Abschnitt id="fahrzeugdaten" titel="Fahrzeugdaten" >
            <div className="mb-4 empty:hidden">
              <ScheinKasten kundeId={f.kunde?.id ?? null} f={zeile} typen={typen} kundeEmail={kontakt?.email} offen={schein === "1"} />
            </div>
            {angaben.length ? (
              <dl className="mb-4 grid grid-cols-[8rem_minmax(0,1fr)] gap-y-1.5 text-sm">
                {angaben.map(([l, w]) => (
                  <div key={l} className="contents">
                    <dt className="text-grau">{l}</dt>
                    <dd className="zahlen break-words">{w}</dd>
                  </div>
                ))}
              </dl>
            ) : null}
            <details open={bearbeiten === "1"}>
              <summary className="cursor-pointer text-sm font-semibold">{angaben.length ? "Fahrzeugdaten ergänzen oder ändern" : "+ Fahrzeugdaten eintragen"}</summary>
              <div className="mt-4">
                <FahrzeugFelder kundeId={f.kunde?.id ?? null} f={zeile} typen={typen} />
              </div>
            </details>
          </Abschnitt>
          <Abschnitt titel="Steht an">
            {a.kommend.length || a.anstehend.length ? (
              <ul className="divide-y divide-linie text-sm">
                {a.kommend.map((t) => (
                  <li key={t.id}>
                    <Link href={`/admin/termine/${t.id}`} className="flex items-center justify-between gap-3 py-2 hover:bg-papier">
                      <span className="min-w-0">
                        <span className="font-semibold">{t.leistung_name}</span>
                        <span className="zahlen block text-grau">{t.beginn ? datumZeit(t.beginn) : "noch ohne Termin"}</span>
                      </span>
                      <Marke ton="hell">{STATUS_TEXT[t.status as Termin["status"]]}</Marke>
                    </Link>
                  </li>
                ))}
                {a.anstehend.map((x) => (
                  <li key={x.text} className="flex items-start justify-between gap-3 py-2">
                    <span className={x.faellig ? "font-semibold text-rot" : ""}>{x.text}</span>
                    {x.text.startsWith("HU") ? null : <span className="zahlen shrink-0 text-grau">{datum(x.tag)}</span>}
                  </li>
                ))}
              </ul>
            ) : (
              <p className="text-sm text-grau">Nichts geplant. Die HU erscheint hier, sobald sie am Fahrzeug eingetragen ist.</p>
            )}
          </Abschnitt>
          <Abschnitt titel="Festgestellte Mängel">
            {a.maengel.length ? (
              <ul className="divide-y divide-linie text-sm">
                {a.maengel.map((m) => (
                  <Ausblenden key={m.id} als="li" className="py-2.5 first:pt-0">
                    <div className="flex items-start justify-between gap-3">
                      <span className="min-w-0">
                        <Link href={`/admin/termine/${m.terminId}`} className="hover:underline">{m.text}</Link>
                        <span className="zahlen block text-grau">
                          {datum(m.tag)}
                          {m.cent ? ` · ${euro(m.cent)}` : ""}
                        </span>
                      </span>
                      <Marke ton={m.offen ? "warnung" : m.stand === "behoben" ? "ok" : "hell"}>{m.stand}</Marke>
                    </div>
                    {m.offen && m.zusatzId ? (
                      <Formular aktion={zusatzAbhakenAktion.bind(null, m.zusatzId)} className="mt-2">
                        <Senden art="rahmen" klein vorab="Erledigt">Als erledigt abhaken</Senden>
                      </Formular>
                    ) : null}
                  </Ausblenden>
                ))}
              </ul>
            ) : (
              <p className="text-sm text-grau">Keine Mängel dokumentiert.</p>
            )}
          </Abschnitt>
          <Abschnitt titel="Kilometerstand">
            <KmVerlauf punkte={a.km} />
          </Abschnitt>
          {a.kvs.length ? (
            <Abschnitt titel="Kostenvoranschläge">
              <ul className="divide-y divide-linie text-sm">
                {a.kvs.map((k) => (
                  <li key={k.id}>
                    <Link href={`/admin/kostenvoranschlaege/${k.id}`} className="grid grid-cols-[minmax(0,1fr)_auto_auto] gap-3 py-2 hover:bg-papier">
                      <span><span className="zahlen">{k.nummer}</span> <span className="text-grau">{datum(k.tag)}</span></span>
                      <span className="text-grau">{k.stand}</span>
                      <span className="zahlen text-right">{euro(k.cent)}</span>
                    </Link>
                  </li>
                ))}
              </ul>
            </Abschnitt>
          ) : null}
        </div>
      </div>
    </>
  );
}
