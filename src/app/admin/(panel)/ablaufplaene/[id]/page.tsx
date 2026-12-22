import Link from "@/components/ort-link";
import { notFound } from "next/navigation";
import { Abschliessen, Checkliste, KommentarFormular, PunkteErgaenzen } from "@/components/ablauf";
import { Absenden, Formular, Senden } from "@/components/admin/formular";
import { Abschnitt, Auswahl, Feld, Kopf, Marke, Textfeld } from "@/components/admin/ui";
import { DateiKnopf } from "@/components/mobil/datei-knopf";
import { kommentareLaden, personName, planLaden, planNummer, punktAnsicht, punkteLaden, scansLaden } from "@/lib/ablauf/daten";
import { ablaufLoeschen, ablaufOeffnen, ablaufSpeichern } from "@/lib/aktionen/ablauf";
import { benutzerMitRecht } from "@/lib/auth";
import { datumLangText, datumZeit, zeit } from "@/lib/format";
import { db } from "@/lib/supabase/admin";

export const metadata = { title: "Ablaufplan" };

/**
 * Ablaufplan im Büro: Punkte pflegen und abhaken, drucken, eingescannte Blätter und Kommentare aus der Werkstatt
 * ansehen, abschließen oder wieder öffnen.
 */
export default async function AblaufDetail({ params }: { params: Promise<{ id: string }> }) {
  const b = await benutzerMitRecht("termine");
  const { id } = await params;
  const p = await planLaden(id);
  if (!p) notFound();
  const [punkte, kommentare, scans, { data: team }] = await Promise.all([
    punkteLaden(p.id),
    kommentareLaden(p.id),
    scansLaden(p.id),
    db().from("profile").select("id, name").eq("aktiv", true).not("rolle", "is", null).order("name"),
  ]);
  const offen = punkte.filter((x) => !x.erledigt_am).length;
  const t = p.termin;

  return (
    <>
      <Kopf
        zurueck={t ? { href: `/admin/termine/${t.id}`, text: "Termin" } : { href: "/admin/ablaufplaene", text: "Ablaufpläne" }}
        titel={p.titel}
        unter={
          <span className="flex flex-wrap items-center gap-2">
            {p.erledigt_am ? <Marke ton="ok">abgeschlossen</Marke> : offen < punkte.length ? <Marke ton="warnung">in Arbeit</Marke> : <Marke ton="hell">offen</Marke>}
            <span className="zahlen">
              {planNummer(p)} · {punkte.length - offen} von {punkte.length} erledigt
            </span>
          </span>
        }
      >
        <DateiKnopf art="datei" href={`/admin/ablaufplaene/${p.id}/pdf`} className="knopf knopf-rahmen">
          Drucken
        </DateiKnopf>
      </Kopf>
      <div className="grid gap-x-8 lg:grid-cols-[minmax(0,1fr)_22rem]">
        <div>
          <Abschnitt titel="Punkte">
            <Checkliste punkte={punkte.map((x) => punktAnsicht(x, b.id))} aendern buero kamera={false} />
            <div className="mt-4 border-t border-linie pt-4">
              <PunkteErgaenzen planId={p.id} buero />
            </div>
          </Abschnitt>

          <Abschnitt titel="Kommentare aus der Werkstatt">
            {kommentare.length ? (
              <ul className="mb-4 space-y-3">
                {kommentare.map((k) => (
                  <li key={k.id}>
                    <p className="whitespace-pre-line">{k.text}</p>
                    <p className="text-sm text-grau">
                      {k.profil?.name ?? "?"} · {datumZeit(k.erstellt_am)}
                    </p>
                  </li>
                ))}
              </ul>
            ) : (
              <p className="mb-4 text-grau">Noch keine Kommentare.</p>
            )}
            <KommentarFormular planId={p.id} />
          </Abschnitt>

          <Abschnitt titel="Eingescannte Blätter">
            {scans.length ? (
              <ul className="space-y-6">
                {scans.map((s) => {
                  const haken = Object.values((s.ergebnis.haken ?? {}) as Record<string, boolean>).filter(Boolean).length;
                  return (
                    <li key={s.id} className="grid gap-3 sm:grid-cols-[8rem_minmax(0,1fr)]">
                      <DateiKnopf art="datei" href={s.url} className="block bg-boden">
                        {/* eslint-disable-next-line @next/next/no-img-element */}
                        <img src={s.url} alt={`Seite ${s.seite}`} className="w-full" loading="lazy" />
                      </DateiKnopf>
                      <div className="min-w-0">
                        <p>
                          Seite {s.seite} · {haken === 1 ? "1 Haken" : `${haken} Haken`}
                          {s.ergebnis.fertig ? " · „alles erledigt“ angekreuzt" : ""}
                        </p>
                        <p className="text-sm text-grau">
                          eingelesen {datumZeit(s.erstellt_am)}
                          {s.profil?.name ? ` von ${s.profil.name}` : ""}
                        </p>
                        {s.notizen_url && s.ergebnis.notizen ? (
                          <>
                            <p className="mt-3 text-sm font-semibold">Bemerkungen auf dem Blatt</p>
                            {/* eslint-disable-next-line @next/next/no-img-element */}
                            <img src={s.notizen_url} alt="Handschriftliche Bemerkungen" className="mt-1 w-full border border-linie" loading="lazy" />
                          </>
                        ) : null}
                      </div>
                    </li>
                  );
                })}
              </ul>
            ) : (
              <p className="text-grau">Ausgedruckt und von Hand ausgefüllt? In der Werkstatt-App diesen Plan öffnen und unter „Blatt einscannen“ fotografieren, die Haken werden übernommen. Der QR-Code auf dem Blatt führt mit der Handykamera direkt dorthin.</p>
            )}
          </Abschnitt>
        </div>

        <div>
          <Abschnitt titel="Plan">
            <Formular aktion={ablaufSpeichern.bind(null, p.id)} className="grid gap-4">
              <Feld label="Titel" name="titel" wert={p.titel} required maxLength={160} />
              {t ? (
                <div>
                  <span className="label">Termin</span>
                  <Link href={`/admin/termine/${t.id}`} className="block hover:underline">
                    {t.leistung_name}
                    {t.fahrzeug ? ` · ${t.fahrzeug.kennzeichen}` : ""}
                  </Link>
                  <p className="text-sm text-grau">
                    {t.beginn ? `${datumLangText(t.beginn)}, ${zeit(t.beginn)} Uhr` : "noch ohne Termin"}
                    {" · "}
                    {personName(p) ?? "noch niemand eingeteilt"}
                  </p>
                </div>
              ) : (
                <Auswahl label="Mitarbeiter" name="zugewiesen_an" wert={p.zugewiesen_an} leer="noch niemand" optionen={((team ?? []) as { id: string; name: string }[]).map((x) => [x.id, x.name || "ohne Namen"])} />
              )}
              <Textfeld label="Hinweis für die Werkstatt" name="hinweis" wert={p.hinweis} zeilen={3} />
              <div>
                <Senden vorab="Gespeichert">Speichern</Senden>
              </div>
            </Formular>
          </Abschnitt>

          <Abschnitt titel="Abschluss">
            {p.erledigt_am ? (
              <>
                <p className="mb-3">
                  Abgeschlossen {datumZeit(p.erledigt_am)}
                  {p.abschluss?.name ? ` von ${p.abschluss.name}` : ""}.
                </p>
                <Formular aktion={ablaufOeffnen.bind(null, p.id)} className="grid">
                  <Senden art="rahmen" vorab="Wieder offen">Wieder öffnen</Senden>
                </Formular>
              </>
            ) : (
              <Abschliessen planId={p.id} offen={offen} />
            )}
          </Abschnitt>

          <Formular aktion={ablaufLoeschen.bind(null, p.id)} bestaetigen="Ablaufplan mit allen Haken, Fotos, Kommentaren und Scans löschen?" className="px-1">
            <Absenden className="min-h-8 text-sm text-grau underline hover:text-rot">Ablaufplan löschen</Absenden>
          </Formular>
        </div>
      </div>
    </>
  );
}
