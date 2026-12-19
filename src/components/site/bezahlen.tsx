"use client";

import Link from "next/link";
import { useActionState, useState } from "react";
import { bezahlen } from "@/app/(site)/z/[token]/actions";
import { euro } from "@/lib/format";
import { LEER } from "@/lib/forms";

/** Wahl Anzahlung oder voller Festpreis, AGB-Häkchen, dann weiter zur Bezahlseite. */
export function Bezahlen({ token, anzahlungCent, vollCent }: { token: string; anzahlungCent: number; vollCent: number | null }) {
  const [art, setArt] = useState<"anzahlung" | "voll">("anzahlung");
  const [zustand, aktion, laeuft] = useActionState(bezahlen.bind(null, token), LEER);
  const betrag = art === "voll" && vollCent ? vollCent : anzahlungCent;
  return (
    <form action={aktion} className="grid gap-5">
      {vollCent && vollCent > anzahlungCent ? (
        <fieldset className="grid gap-2">
          <legend className="label">Was möchten Sie zahlen?</legend>
          {(
            [
              ["anzahlung", `Nur die Anzahlung: ${euro(anzahlungCent)}`, "Den Rest zahlen Sie wie gewohnt bei Abholung."],
              ["voll", `Gleich alles: ${euro(vollCent)}`, "Der Festpreis ist dann schon bezahlt; nur Mehrarbeit nach Ihrer Zustimmung käme dazu."],
            ] as const
          ).map(([wert, text, hilfe]) => (
            <label key={wert} className={`flex cursor-pointer gap-3 rounded-md border p-4 ${art === wert ? "border-grau bg-white/[0.06]" : "border-linie bg-flaeche"}`}>
              <input type="radio" name="art" value={wert} checked={art === wert} onChange={() => setArt(wert)} className="mt-1" />
              <span>
                <span className="block font-semibold">{text}</span>
                <span className="block text-sm text-grau">{hilfe}</span>
              </span>
            </label>
          ))}
        </fieldset>
      ) : (
        <input type="hidden" name="art" value="anzahlung" />
      )}
      <label className="flex gap-3">
        <input type="checkbox" name="agb" required className="mt-1" />
        <span>
          Ich habe die{" "}
          <Link href="/agb" className="underline" target="_blank">
            AGB
          </Link>{" "}
          gelesen und bin einverstanden, insbesondere mit der Regel zur Absage (§ 10 Abs. 3).
        </span>
      </label>
      {zustand.fehler?.agb ? <p className="text-fehler">{zustand.fehler.agb}</p> : null}
      <button type="submit" disabled={laeuft} className="knopf knopf-rot justify-self-start">
        {laeuft ? "Einen Moment …" : `${euro(betrag)} zahlungspflichtig bezahlen`}
      </button>
      {zustand.status === "fehler" && zustand.meldung ? <p className="text-fehler">{zustand.meldung}</p> : null}
      <p className="text-sm text-grau">Sie werden zu unserem Zahlungsdienst Stripe weitergeleitet (Karte, Apple Pay, Google Pay und weitere).</p>
    </form>
  );
}
