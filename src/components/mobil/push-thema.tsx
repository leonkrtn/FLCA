"use client";

import { useId, useState, useTransition } from "react";

/** Ein Schalter für Push an diese Person, wirkt sofort. Das Gerät selbst schaltet <PushSchalter>. */
export function PushThemaSchalter({ titel, text, an, aktion }: { titel: string; text?: string; an: boolean; aktion: (an: boolean) => Promise<{ ok: boolean; meldung?: string }> }) {
  const [wert, setWert] = useState(an);
  const [laeuft, starten] = useTransition();
  const [fehler, setFehler] = useState("");
  const id = useId();
  return (
    <div>
      <label className="flex min-h-11 items-center justify-between gap-3 text-sm">
        <span className="min-w-0">
          <span className="block font-semibold">{titel}</span>
          {text ? <span id={id} className="block text-grau">{text}</span> : null}
        </span>
        <input
          type="checkbox"
          checked={wert}
          disabled={laeuft}
          aria-describedby={text ? id : undefined}
          onChange={(e) => {
            const neu = e.target.checked;
            setWert(neu);
            setFehler("");
            starten(async () => {
              const r = await aktion(neu);
              if (!r.ok) {
                setWert(!neu);
                setFehler(r.meldung ?? "Nicht gespeichert.");
              }
            });
          }}
          className="size-5 shrink-0 accent-tinte"
        />
      </label>
      {fehler ? <p role="alert" className="text-sm text-rot">{fehler}</p> : null}
    </div>
  );
}
