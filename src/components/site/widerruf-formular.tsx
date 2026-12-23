"use client";

import { useActionState } from "react";
import { widerrufAbsenden } from "@/app/(site)/vertrag-widerrufen/actions";
import { Haken } from "@/components/icons";
import { useAntwortInsBild } from "@/components/site/ins-bild";
import { FALLE, LEER } from "@/lib/forms";
import type { WiderrufVorlage } from "@/lib/widerruf-regeln";
import { abgesichert } from "@/lib/verbindung";

/**
 * Widerrufsfunktion (§ 356a BGB): Name, Vertrag und E-Mail für die Eingangsbestätigung, dann „Widerruf bestätigen“.
 * Vom Termin, KV oder der Zahlung kommend ist alles vorausgefüllt; der Kunde kann es ändern.
 */
export function WiderrufFormular({ vorlage }: { vorlage: WiderrufVorlage }) {
  const [zustand, aktion, sendet] = useActionState(abgesichert(widerrufAbsenden), LEER);
  useAntwortInsBild(zustand.status === "ok", sendet, "widerruf-da");

  if (zustand.status === "ok") {
    return (
      <div id="widerruf-da" role="status" className="flex gap-4 rounded-lg bg-flaeche p-6">
        <span className="flex size-10 shrink-0 items-center justify-center rounded-full bg-white/10 text-tinte ring-1 ring-linie">
          <Haken />
        </span>
        <p className="text-lg">{zustand.meldung}</p>
      </div>
    );
  }

  const f = zustand.fehler ?? {};
  const w = (n: keyof WiderrufVorlage) => zustand.werte?.[n] ?? vorlage[n];
  return (
    <form key={zustand.versuch} action={aktion} className="grid gap-5" noValidate>
      <input type="hidden" name="termin" value={vorlage.termin} />
      <input type="hidden" name="kv" value={vorlage.kv} />
      <div className="absolute -left-[9999px]" aria-hidden>
        <input type="text" name={FALLE} tabIndex={-1} autoComplete="off" />
      </div>
      <div>
        <label htmlFor="w-name" className="label">
          Ihr Name
        </label>
        <input id="w-name" name="name" autoComplete="name" defaultValue={w("name")} aria-invalid={f.name ? true : undefined} className="feld" />
        {f.name ? <p className="mt-1 text-sm text-fehler">{f.name}</p> : null}
      </div>
      <div>
        <label htmlFor="w-vertrag" className="label">
          Welchen Vertrag widerrufen Sie?
        </label>
        <textarea
          id="w-vertrag"
          name="vertrag"
          rows={3}
          defaultValue={w("vertrag")}
          placeholder="z. B. Termin für Ölwechsel am 22. Dezember, Kennzeichen OF-AB 123, oder die Auftragsnummer"
          aria-invalid={f.vertrag ? true : undefined}
          className="feld"
        />
        {f.vertrag ? <p className="mt-1 text-sm text-fehler">{f.vertrag}</p> : null}
      </div>
      <div>
        <label htmlFor="w-email" className="label">
          E-Mail für die Eingangsbestätigung
        </label>
        <input id="w-email" name="email" type="email" autoComplete="email" defaultValue={w("email")} aria-invalid={f.email ? true : undefined} className="feld" />
        {f.email ? <p className="mt-1 text-sm text-fehler">{f.email}</p> : null}
      </div>
      {zustand.status === "fehler" && zustand.meldung ? <p className="text-fehler">{zustand.meldung}</p> : null}
      <button type="submit" disabled={sendet} className="knopf knopf-rot justify-self-start">
        {sendet ? "Wird gesendet …" : "Widerruf bestätigen"}
      </button>
    </form>
  );
}
