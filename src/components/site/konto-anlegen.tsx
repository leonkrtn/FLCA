"use client";

import { useActionState } from "react";
import { Absenden } from "@/components/admin/formular";
import { abmelden, kontoAnlegenAktion } from "@/lib/aktionen/konto";
import { LEER } from "@/lib/forms";
import { abgesichert } from "@/lib/verbindung";

/** Angaben für ein neues Kundenkonto. Die Adresse ist durch den Code schon bestätigt und steht fest. */
export function KontoAnlegen({ email, weiter }: { email: string; weiter: string }) {
  const [zustand, aktion, laeuft] = useActionState(abgesichert(kontoAnlegenAktion.bind(null, weiter)), LEER);
  const feld = (name: string, label: React.ReactNode, extra: React.InputHTMLAttributes<HTMLInputElement>) => (
    <div className="min-w-0">
      <label htmlFor={name} className="label">
        {label}
      </label>
      <input
        id={name}
        name={name}
        defaultValue={zustand.werte?.[name] ?? ""}
        aria-invalid={zustand.fehler?.[name] ? true : undefined}
        aria-describedby={zustand.fehler?.[name] ? `${name}-fehler` : undefined}
        className="feld"
        {...extra}
      />
      {zustand.fehler?.[name] ? (
        <p id={`${name}-fehler`} className="mt-1 text-sm text-fehler">
          {zustand.fehler[name]}
        </p>
      ) : null}
    </div>
  );
  return (
    <>
      <form action={aktion} key={zustand.versuch} className="grid gap-4">
        <div className="grid gap-4 sm:grid-cols-2">
          {feld("vorname", "Vorname", { required: true, autoComplete: "given-name", maxLength: 60 })}
          {feld("nachname", "Nachname", { required: true, autoComplete: "family-name", maxLength: 60 })}
        </div>
        {feld("strasse", "Straße und Hausnummer", { required: true, autoComplete: "street-address", maxLength: 120 })}
        <div className="grid grid-cols-[8rem_minmax(0,1fr)] gap-3">
          {feld("plz", "PLZ", { required: true, inputMode: "numeric", autoComplete: "postal-code", maxLength: 5 })}
          {feld("ort", "Ort", { required: true, autoComplete: "address-level2", maxLength: 80 })}
        </div>
        {feld("telefon", <>Telefon <span className="font-normal text-grau">(optional, für Rückfragen)</span></>, { type: "tel", autoComplete: "tel", maxLength: 40 })}
        <div>
          <p className="label">E-Mail</p>
          <p className="break-words py-1">{email}</p>
        </div>
        <button type="submit" disabled={laeuft} className="knopf knopf-rot justify-self-start">
          {laeuft ? "Wird angelegt …" : "Konto anlegen"}
        </button>
        {zustand.status === "fehler" && zustand.meldung ? <p className="text-fehler" role="alert">{zustand.meldung}</p> : null}
      </form>
      <form action={abmelden} className="mt-8 text-sm text-grau">
        Falsche Adresse? <Absenden className="underline">Mit einer anderen anmelden</Absenden>
      </form>
    </>
  );
}
