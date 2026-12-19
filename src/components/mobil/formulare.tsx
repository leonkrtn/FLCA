"use client";

import { useState } from "react";
import { uploadAdresse } from "@/app/admin/upload-actions";
import { Formular, Senden } from "@/components/admin/formular";
import { Kamera } from "@/components/icons";
import { DateiKnopf } from "@/components/mobil/datei-knopf";
import { formularEntfernen, formularHinzufuegen, formularSichtbar } from "@/lib/aktionen/formulare";

type Art = { name: string; fuerKunde: boolean };
type Eintrag = { id: string; art: string; fuer_kunde: boolean; erstellt_am: string; profil?: { name: string } | null };

const datum = new Intl.DateTimeFormat("de-DE", { day: "2-digit", month: "2-digit", hour: "2-digit", minute: "2-digit", timeZone: "Europe/Berlin" });

/**
 * Formulare am Auftrag (Achsvermessung, AU-Protokoll, Fehlerspeicher …): Liste und Hochladen. Foto aus der
 * Kamera oder ein PDF; „Für den Kunden“ ist je Art vorausgewählt (Einstellungen → Formulare am Auftrag).
 */
export function FormulareAmAuftrag({ terminId, formulare, arten }: { terminId: string; formulare: Eintrag[]; arten: Art[] }) {
  const [art, setArt] = useState(arten[0]?.name ?? "");
  const [fuerKunde, setFuerKunde] = useState(arten[0]?.fuerKunde ?? false);
  const [datei, setDatei] = useState<{ pfad: string; name: string } | null>(null);
  const [stand, setStand] = useState("");
  const [formularSchluessel, setFormularSchluessel] = useState(0);

  async function hochladen(f: File | undefined) {
    setDatei(null);
    if (!f) return;
    setStand("Wird hochgeladen …");
    const typ = f.type || (/\.heic$/i.test(f.name) ? "image/heic" : /\.pdf$/i.test(f.name) ? "application/pdf" : "image/jpeg");
    const a = await uploadAdresse("auftragsfotos", "formulare", typ);
    if (!a.ok) return setStand(a.meldung);
    const body = new FormData();
    body.append("cacheControl", "3600");
    body.append("", f);
    const res = await fetch(a.url, { method: "PUT", body }).catch(() => null);
    if (!res?.ok) return setStand("Upload fehlgeschlagen. Bitte noch einmal.");
    setDatei({ pfad: a.pfad, name: f.name });
    setStand("");
  }

  return (
    <div className="grid gap-4">
      {formulare.length ? (
        <ul className="divide-y divide-linie border-y border-linie">
          {formulare.map((f) => (
            <li key={f.id} className="flex flex-wrap items-center gap-x-3 gap-y-2 py-2">
              <DateiKnopf art="datei" href={`/admin/termine/formular/${f.id}`} className="min-w-0 flex-1 font-semibold underline">
                {f.art}
              </DateiKnopf>
              <span className="text-sm text-grau">
                {datum.format(new Date(f.erstellt_am))}
                {f.profil?.name ? ` · ${f.profil.name}` : ""}
              </span>
              <div className="knopfreihe">
                <Formular aktion={formularSichtbar.bind(null, f.id, !f.fuer_kunde)}>
                  <Senden art="rahmen" klein vorab={f.fuer_kunde ? "Nur intern" : "Für den Kunden"}>
                    {f.fuer_kunde ? "Kunde sieht es" : "Nur intern"}
                  </Senden>
                </Formular>
                {f.fuer_kunde ? null : (
                  <Formular aktion={formularEntfernen.bind(null, f.id)} bestaetigen={`${f.art} löschen?`}>
                    <Senden art="rahmen" klein>
                      Löschen
                    </Senden>
                  </Formular>
                )}
              </div>
            </li>
          ))}
        </ul>
      ) : null}

      <Formular
        key={formularSchluessel}
        aktion={async (v, fd) => {
          const e = await formularHinzufuegen(terminId, v, fd);
          if (e.status === "ok") {
            setDatei(null);
            setFormularSchluessel((n) => n + 1);
          }
          return e;
        }}
        className="grid gap-3"
      >
        <input type="hidden" name="pfad" value={datei?.pfad ?? ""} />
        <label className="block">
          <span className="label">Formular</span>
          <select
            name="art"
            value={art}
            onChange={(e) => {
              setArt(e.target.value);
              setFuerKunde(arten.find((a) => a.name === e.target.value)?.fuerKunde ?? false);
            }}
            className="feld"
          >
            {arten.map((a) => (
              <option key={a.name}>{a.name}</option>
            ))}
            {arten.some((a) => a.name === "Sonstiges") ? null : <option>Sonstiges</option>}
          </select>
        </label>
        <div className="knopfreihe">
          <label className="knopf knopf-rahmen cursor-pointer">
            <Kamera /> Fotografieren
            <input type="file" accept="image/*" capture="environment" className="sr-only" onChange={(e) => hochladen(e.target.files?.[0])} />
          </label>
          <label className="knopf knopf-rahmen cursor-pointer">
            Datei oder PDF
            <input type="file" accept="image/*,application/pdf" className="sr-only" onChange={(e) => hochladen(e.target.files?.[0])} />
          </label>
        </div>
        {stand ? <p className="text-sm text-grau">{stand}</p> : null}
        {datei ? <p className="text-sm">Bereit: {datei.name}</p> : null}
        <label className="flex min-h-10 cursor-pointer items-center gap-3">
          <input type="checkbox" name="fuer_kunde" checked={fuerKunde} onChange={(e) => setFuerKunde(e.target.checked)} className="size-5 accent-tinte" />
          <span>Für den Kunden sichtbar (Terminseite und Kundenkonto)</span>
        </label>
        {datei ? <Senden vorab="Gespeichert">Formular speichern</Senden> : null}
      </Formular>
    </div>
  );
}
