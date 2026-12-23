"use client";

import Link from "next/link";
import { useActionState, useState } from "react";
import { zusatzOnlineAntworten } from "@/app/(site)/t/[token]/actions";
import { useAntwortInsBild } from "@/components/site/ins-bild";
import { euro } from "@/lib/format";
import { LEER } from "@/lib/forms";
import { abgesichert } from "@/lib/verbindung";

/** Was der Kunde sieht. Bewusst keine ganzen Positionen: Darin stünde unser Einkaufspreis. */
export type ZusatzAngebot = { id: string; titel: string; beschreibung: string; zeilen: string[]; cent: number; fotos: { id: string; url: string }[] };

/**
 * Freigabe von Zusatzarbeiten, jede für sich. Sobald eine dabei ist, wird daraus ein Vertrag im Fernabsatz: Knopf
 * „Zahlungspflichtig beauftragen“, AGB und das Verlangen nach sofortigem Beginn wie in `AuftragErteilen`. Lehnt der
 * Kunde alles ab, gibt es nichts zu bezahlen, dann heißt der Knopf schlicht „Antwort senden“.
 */
export function ZusatzAntwort({ token, name, angebote }: { token: string; name: string; angebote: ZusatzAngebot[] }) {
  const [zustand, aktion, laeuft] = useActionState(abgesichert(zusatzOnlineAntworten.bind(null, token)), LEER);
  useAntwortInsBild(zustand.status === "ok", laeuft, "zusatz");
  const [wahl, setWahl] = useState<Record<string, "ja" | "nein">>({});
  const summe = angebote.reduce((s, a) => s + (wahl[a.id] === "ja" ? a.cent : 0), 0);
  const etwas = angebote.some((a) => wahl[a.id] === "ja");
  const alle = angebote.every((a) => wahl[a.id]);
  if (zustand.status === "ok") return <p className="text-lg font-semibold" role="status">{zustand.meldung}</p>;
  return (
    <form action={aktion} className="grid gap-4">
      {angebote.map((a) => (
        <fieldset key={a.id} className="rounded-lg bg-flaeche p-4 md:p-5">
          <legend className="sr-only">{a.titel}</legend>
          <div className="flex items-start justify-between gap-4">
            <h3 className="min-w-0 text-lg font-semibold">{a.titel}</h3>
            <p className="zahlen shrink-0 text-lg font-semibold">{euro(a.cent)}</p>
          </div>
          {a.beschreibung ? <p className="mt-1 whitespace-pre-line text-grau">{a.beschreibung}</p> : null}
          {a.fotos.length ? (
            <div className="mt-3 grid grid-cols-2 gap-2 sm:grid-cols-3">
              {a.fotos.map((f, i) => (
                <a key={f.id} href={f.url} target="_blank" rel="noreferrer" className="block aspect-4/3 overflow-hidden rounded-md bg-boden">
                  {/* eslint-disable-next-line @next/next/no-img-element -- signierter Link aus dem privaten Speicher */}
                  <img src={f.url} alt={`${a.titel}, Foto ${i + 1}`} className="size-full object-cover" />
                </a>
              ))}
            </div>
          ) : null}
          {a.zeilen.length ? (
            <ul className="mt-3 text-sm text-grau">
              {a.zeilen.map((z, i) => (
                <li key={i}>{z}</li>
              ))}
            </ul>
          ) : null}
          <div className="mt-4 flex flex-wrap gap-2">
            {(
              [
                ["ja", "Ja, bitte machen"],
                ["nein", "Nein, jetzt nicht"],
              ] as const
            ).map(([w, t]) => (
              <label key={w} className="flex min-h-11 flex-1 cursor-pointer items-center gap-3 rounded-[6px] bg-boden px-4 py-2 has-checked:bg-tinte has-checked:text-boden has-focus-visible:outline-2 has-focus-visible:outline-tinte sm:flex-none">
                <input type="radio" name={`arbeit_${a.id}`} value={w} required checked={wahl[a.id] === w} onChange={() => setWahl((x) => ({ ...x, [a.id]: w }))} className="size-4 accent-graphit" />
                <span className="font-medium">{t}</span>
              </label>
            ))}
          </div>
        </fieldset>
      ))}

      <div className="grid max-w-xl gap-4 pt-2">
        <label className="block">
          <span className="label">Ihr Name</span>
          <input name="name" defaultValue={zustand.werte?.name ?? name} required autoComplete="name" className="feld" />
        </label>
        {etwas ? (
          <>
            <p className="text-lg">
              Zusätzlich zum Auftrag: <span className="zahlen font-semibold">{euro(summe)}</span> <span className="text-sm text-grau">inkl. MwSt.</span>
            </p>
            <label className="flex cursor-pointer items-start gap-3">
              <input type="checkbox" name="einverstanden" required className="mt-1 size-5 shrink-0 accent-tinte" />
              <span>
                Ich beauftrage die ausgewählten Arbeiten zu den genannten Preisen. Es gelten die{" "}
                <Link href="/agb" target="_blank" className="underline">
                  Allgemeinen Geschäftsbedingungen
                </Link>
                .
              </span>
            </label>
            <label className="flex cursor-pointer items-start gap-3">
              <input type="checkbox" name="vorab" required className="mt-1 size-5 shrink-0 accent-tinte" />
              <span>
                Ich verlange ausdrücklich, dass Sie vor Ablauf der Widerrufsfrist mit den Arbeiten beginnen. Mir ist bekannt, dass mein Widerrufsrecht erlischt, sobald der Auftrag vollständig ausgeführt ist, und dass ich bei einem Widerruf die bis dahin erbrachten Arbeiten anteilig bezahle (
                <Link href="/widerruf" target="_blank" className="underline">
                  Widerrufsbelehrung
                </Link>
                ).
              </span>
            </label>
          </>
        ) : null}
        <button type="submit" disabled={laeuft} className="knopf knopf-rot justify-self-start">
          {laeuft ? "Wird gesendet …" : etwas ? "Zahlungspflichtig beauftragen" : "Antwort senden"}
        </button>
        {!alle && zustand.status !== "fehler" ? <p className="text-sm text-grau">Bitte bei jeder Arbeit wählen. Was Sie jetzt nicht möchten, merken wir uns für den nächsten Besuch.</p> : null}
        {zustand.status === "fehler" ? <p className="text-fehler" role="alert">{zustand.meldung}</p> : null}
      </div>
    </form>
  );
}
