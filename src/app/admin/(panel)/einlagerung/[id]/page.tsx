import Link from "@/components/ort-link";
import { notFound } from "next/navigation";
import { EinlagerungFelder } from "@/components/admin/einlagerung-felder";
import { Formular, Senden } from "@/components/admin/formular";
import { Abschnitt, Feld, Kopf, Marke } from "@/components/admin/ui";
import { DateiKnopf } from "@/components/mobil/datei-knopf";
import { EinlagerungFotoFeld } from "@/components/admin/einlagerung-fotos";
import { weich } from "@/lib/fehler";
import { auslagern, einlagerungFotoLoeschen, einlagerungSpeichern } from "@/lib/aktionen/einlagerung";
import { benutzerMitRecht } from "@/lib/auth";
import { datum } from "@/lib/format";
import { db, dbRoh } from "@/lib/supabase/admin";
import { berlinDatum } from "@/lib/zeit";

export default async function EinlagerungDetail({ params }: { params: Promise<{ id: string }> }) {
  await benutzerMitRecht("einlagerung");
  const { id } = await params;
  const { data: e } = await db().from("einlagerungen").select("*, kunde:kunden(id, name, telefon), fahrzeug:fahrzeuge(kennzeichen, marke_modell)").eq("id", id).maybeSingle();
  if (!e) notFound();
  const fotos = await weich(
    async () => {
      const { data } = await dbRoh().from("einlagerung_fotos").select("id, pfad").eq("einlagerung_id", id).order("erstellt_am");
      const liste = (data ?? []) as { id: string; pfad: string }[];
      const urls = liste.length ? ((await db().storage.from("auftragsfotos").createSignedUrls(liste.map((f) => f.pfad), 3600)).data ?? []) : [];
      return liste.map((f, i) => ({ id: f.id, url: urls[i]?.signedUrl ?? "" }));
    },
    [],
    "Fotos der Einlagerung",
  );
  return (
    <>
      <Kopf titel={`Räder ${e.fahrzeug?.kennzeichen ?? ""}`} marke={<Marke ton={e.ausgelagert_am ? "hell" : "ok"}>{e.ausgelagert_am ? `ausgelagert ${datum(e.ausgelagert_am)}` : "im Lager"}</Marke>} zurueck={{ href: "/admin/einlagerung", text: "Einlagerung" }} />
      <div className="spalten">
        <Abschnitt titel="Räder" aktion={<span className="zahlen">Nr. {e.nummer}</span>}>
          <Formular aktion={einlagerungSpeichern.bind(null, e.id)} className="grid gap-4 sm:grid-cols-2">
            <EinlagerungFelder e={e} />
            <EinlagerungFotoFeld pflicht={false} />
            <div><Senden vorab="Gespeichert">Speichern</Senden></div>
          </Formular>
        </Abschnitt>
        <div>
          <Abschnitt titel="Fotos">
            {fotos.length ? (
              <ul className="grid grid-cols-2 gap-2">
                {fotos.map((f, i) => (
                  <li key={f.id} className="grid gap-1">
                    <DateiKnopf art="datei" href={f.url} className="block aspect-square overflow-hidden bg-boden">
                      {/* eslint-disable-next-line @next/next/no-img-element -- kurz gültiger Link aus dem privaten Speicher */}
                      <img src={f.url} alt={`Foto ${i + 1} der Räder`} className="size-full object-cover" loading="lazy" />
                    </DateiKnopf>
                    <Formular aktion={einlagerungFotoLoeschen.bind(null, f.id)} bestaetigen="Foto löschen?">
                      <Senden art="rahmen" klein>
                        Löschen
                      </Senden>
                    </Formular>
                  </li>
                ))}
              </ul>
            ) : (
              <p className="text-sm text-fehler">Noch kein Foto. Bitte beim nächsten Wechsel aufnehmen.</p>
            )}
          </Abschnitt>
          <Abschnitt titel="Kunde">
            {e.kunde ? <Link href={`/admin/kunden/${e.kunde.id}`} className="font-semibold hover:underline">{e.kunde.name}</Link> : "–"}
            <p className="text-grau">{e.kunde?.telefon}</p>
          </Abschnitt>
          {!e.ausgelagert_am ? (
            <Abschnitt titel="Auslagern">
              <Formular aktion={auslagern.bind(null, e.id)} className="grid gap-3">
                <Feld label="Datum" name="am" typ="date" wert={berlinDatum()} />
                <Senden art="rahmen" vorab="Ausgelagert">Als ausgelagert markieren</Senden>
              </Formular>
            </Abschnitt>
          ) : null}
        </div>
      </div>
    </>
  );
}
