import { Aktionen } from "@/components/mobil/aktionen";
import { notFound } from "next/navigation";
import { Abschliessen, Checkliste, KommentarFormular, PunkteErgaenzen } from "@/components/ablauf";
import { ScanEinlesen } from "@/components/mobil/ablauf-scan";
import { DateiKnopf } from "@/components/mobil/datei-knopf";
import { Klappe } from "@/components/mobil/klappe";
import { Gruppe, Inhalt, Karte, MobilKopf } from "@/components/mobil/teile";
import { Formular, Senden } from "@/components/admin/formular";
import { Auswahl, Feld, Textfeld } from "@/components/admin/ui";
import { kommentareLaden, personName, planLaden, punktAnsicht, punkteLaden, scansLaden } from "@/lib/ablauf/daten";
import { ablaufLoeschen, ablaufOeffnen, ablaufSpeichern } from "@/lib/aktionen/ablauf";
import { benutzerMitRecht } from "@/lib/auth";
import { datumKurzText, datumZeit, zeit } from "@/lib/format";
import { db } from "@/lib/supabase/admin";

export const metadata = { title: "Ablaufplan" };

/**
 * Ablaufplan in der Werkstatt-App (Inhaber und Büro): ausgefülltes Blatt fotografieren und die Haken übernehmen,
 * Punkte abhaken und pflegen, eingescannte Blätter und Kommentare ansehen, abschließen. Eingescannt wird nur hier,
 * am Plan selbst; ein Blatt eines anderen Plans wird abgewiesen.
 */
export default async function AppAblaufplan({ params }: { params: Promise<{ id: string }> }) {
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
      <MobilKopf titel={p.titel} zurueck={t ? `/app/termine/${t.id}` : "/app/ablaufplaene"}
        aktion={
          <Aktionen
            mehr={
              <>
                <DateiKnopf art="datei" href={`/admin/ablaufplaene/${p.id}/pdf`} className="knopf">
                  Blatt zum Ausfüllen drucken
                </DateiKnopf>
                {p.erledigt_am ? (
                  <Formular aktion={ablaufOeffnen.bind(null, p.id)}>
                    <Senden art="rahmen" vorab="Wieder offen">Wieder öffnen</Senden>
                  </Formular>
                ) : null}
                <Formular aktion={ablaufLoeschen.bind(null, p.id)} bestaetigen="Ablaufplan mit allen Haken, Fotos, Kommentaren und Scans löschen?">
                  <Senden art="gefahr">Ablaufplan löschen</Senden>
                </Formular>
              </>
            }
          />
        }
      />
      <Inhalt>
        <div className="grid gap-2">
        <Karte href={t ? `/app/termine/${t.id}` : undefined}>
          {t ? (
            <>
              <p className="zahlen font-semibold">{t.fahrzeug?.kennzeichen ?? "ohne Kennzeichen"}</p>
              <p className="text-sm">{[t.fahrzeug?.marke_modell, t.kunde?.name].filter(Boolean).join(" · ")}</p>
              <p className="zahlen text-sm text-grau">{[t.beginn ? `${datumKurzText(t.beginn)}, ${zeit(t.beginn)} Uhr` : "noch ohne Termin", personName(p) ?? "niemand eingeteilt"].join(" · ")}</p>
            </>
          ) : (
            <p className="text-sm text-grau">Ohne Termin · {personName(p) ?? "niemand eingeteilt"}</p>
          )}
        </Karte>
        {p.hinweis ? (
          <Karte>
            <p className="text-sm text-grau">Hinweis für die Werkstatt</p>
            <p className="whitespace-pre-line">{p.hinweis}</p>
          </Karte>
        ) : null}
        {p.erledigt_am ? (
          <p className="hinweis hinweis-ok">
            Abgeschlossen {datumZeit(p.erledigt_am)}
            {p.abschluss?.name ? ` von ${p.abschluss.name}` : ""}
          </p>
        ) : null}

        </div>

        <Gruppe titel="Punkte" rechts={<span className="zahlen">{punkte.length - offen} von {punkte.length} erledigt</span>}>
          <Karte>
            <Checkliste punkte={punkte.map((x) => punktAnsicht(x, b.id))} aendern buero />
          </Karte>
          <div className="mt-2 grid gap-2">
            {!p.erledigt_am ? <Abschliessen planId={p.id} offen={offen} /> : null}
            <Klappe id="punkte-neu" titel="Punkte hinzufügen">
              <PunkteErgaenzen planId={p.id} buero />
            </Klappe>
            <Klappe id="einscannen" titel="Ausgefülltes Blatt einscannen">
              <ScanEinlesen planId={p.id} />
            </Klappe>
          </div>
        </Gruppe>

        {scans.length ? (
          <Gruppe titel="Eingescannte Blätter">
            <div className="grid gap-2">
            {scans.map((s) => {
              const haken = Object.values((s.ergebnis.haken ?? {}) as Record<string, boolean>).filter(Boolean).length;
              return (
                <Karte key={s.id}>
                  <div className="flex gap-3">
                    <DateiKnopf art="datei" href={s.url} className="block w-16 shrink-0 bg-boden">
                      {/* eslint-disable-next-line @next/next/no-img-element */}
                      <img src={s.url} alt={`Seite ${s.seite}`} className="w-full" loading="lazy" />
                    </DateiKnopf>
                    <div className="min-w-0">
                      <p>
                        Seite {s.seite} · {haken === 1 ? "1 Haken" : `${haken} Haken`}
                        {s.ergebnis.fertig ? " · alles erledigt" : ""}
                      </p>
                      <p className="text-sm text-grau">
                        {datumZeit(s.erstellt_am)}
                        {s.profil?.name ? ` · ${s.profil.name}` : ""}
                      </p>
                    </div>
                  </div>
                  {s.notizen_url && s.ergebnis.notizen ? (
                    <>
                      <p className="mt-3 text-sm font-semibold">Bemerkungen auf dem Blatt</p>
                      {/* eslint-disable-next-line @next/next/no-img-element */}
                      <img src={s.notizen_url} alt="Handschriftliche Bemerkungen" className="mt-1 w-full border border-linie" loading="lazy" />
                    </>
                  ) : null}
                </Karte>
              );
            })}
            </div>
          </Gruppe>
        ) : null}

        <Gruppe titel="Kommentare">
          <Karte>
            {kommentare.length ? (
              <ul className="mb-4 grid gap-3">
                {kommentare.map((k) => (
                  <li key={k.id}>
                    <p className="whitespace-pre-line">{k.text}</p>
                    <p className="text-sm text-grau">
                      {k.profil?.name ?? "?"} · {datumZeit(k.erstellt_am)}
                    </p>
                  </li>
                ))}
              </ul>
            ) : null}
            <KommentarFormular planId={p.id} />
          </Karte>
        </Gruppe>

        <Klappe id="plan" titel="Titel, Hinweis und Mitarbeiter">
          <Formular aktion={ablaufSpeichern.bind(null, p.id)} className="grid gap-4">
            <Feld label="Titel" name="titel" wert={p.titel} required maxLength={160} />
            {/* Am Termin arbeitet, wer dort eingeteilt ist */}
            {t ? null : <Auswahl label="Mitarbeiter" name="zugewiesen_an" wert={p.zugewiesen_an} leer="noch niemand" optionen={((team ?? []) as { id: string; name: string }[]).map((x) => [x.id, x.name || "ohne Namen"])} />}
            <Textfeld label="Hinweis für die Werkstatt" name="hinweis" wert={p.hinweis} zeilen={3} />
            <Senden className="w-full" vorab="Gespeichert">Speichern</Senden>
          </Formular>
        </Klappe>
      </Inhalt>
    </>
  );
}
