"use client";

import Link from "next/link";
import { useActionState, useState } from "react";
import { codeAnfordern, codePruefen } from "@/lib/aktionen/konto";
import { type Ergebnis, LEER } from "@/lib/forms";
import { abgesichert } from "@/lib/verbindung";

/** Anmeldung in zwei Schritten: Adresse, dann der Code aus der Mail. */
export function KontoAnmeldung({ weiter }: { weiter: string }) {
  const [anfrage, anfordern, sendet] = useActionState(abgesichert(codeAnfordern), LEER);
  const [pruefung, pruefen, prueft] = useActionState(abgesichert(codePruefen.bind(null, weiter)), LEER);
  // „Andere Adresse“ verwirft genau diese Antwort; die nächste Anforderung ist ein neues Ergebnis
  const [verworfen, setVerworfen] = useState<Ergebnis | null>(null);
  const email = (anfrage.status === "ok" && anfrage !== verworfen ? (anfrage.daten?.email as string | undefined) : undefined) ?? "";

  if (email) {
    return (
      <form action={pruefen} className="grid gap-4" key={pruefung.versuch}>
        <input type="hidden" name="email" value={email} />
        <p>
          Wir haben einen Code an <span className="font-semibold">{email}</span> geschickt. Er gilt eine Stunde.
        </p>
        <div>
          <label htmlFor="code" className="label">
            Code aus der Mail
          </label>
          <input
            id="code"
            name="code"
            inputMode="numeric"
            autoComplete="one-time-code"
            pattern="[0-9 ]*"
            maxLength={14}
            required
            autoFocus
            aria-invalid={pruefung.fehler?.code ? true : undefined}
            className="feld zahlen text-2xl tracking-[0.3em]"
          />
          {pruefung.fehler?.code ? <p className="mt-1 text-sm text-fehler">{pruefung.fehler.code}</p> : null}
        </div>
        <div className="knopfreihe">
          <button type="submit" disabled={prueft} className="knopf knopf-rot">
            {prueft ? "Wird geprüft …" : "Anmelden"}
          </button>
          <button type="button" onClick={() => setVerworfen(anfrage)} className="knopf knopf-rahmen">
            Andere Adresse
          </button>
        </div>
        {pruefung.status === "fehler" && pruefung.meldung ? <p className="text-fehler">{pruefung.meldung}</p> : null}
        <p className="text-sm text-grau">Keine Mail? Schauen Sie im Spam-Ordner nach oder fordern Sie mit „Andere Adresse“ einen neuen Code an.</p>
      </form>
    );
  }

  return (
    <form action={anfordern} className="grid gap-4">
      <div>
        <label htmlFor="email" className="label">
          E-Mail
        </label>
        <input id="email" name="email" type="email" autoComplete="email" inputMode="email" defaultValue={anfrage.werte?.email ?? ""} required className="feld" />
        {anfrage.fehler?.email ? <p className="mt-1 text-sm text-fehler">{anfrage.fehler.email}</p> : null}
      </div>
      <button type="submit" disabled={sendet} className="knopf knopf-rot justify-self-start">
        {sendet ? "Wird gesendet …" : "Code senden"}
      </button>
      {anfrage.status === "fehler" && anfrage.meldung ? <p className="text-fehler">{anfrage.meldung}</p> : null}
      <p className="text-sm text-grau">
        Mit dem Konto speichern wir Ihre Adresse zur Anmeldung. Mehr dazu in der{" "}
        <Link href="/datenschutz" className="underline">
          Datenschutzerklärung
        </Link>
        .
      </p>
    </form>
  );
}
