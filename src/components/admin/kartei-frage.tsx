"use client";

import { useEffect, useRef, useState } from "react";

/**
 * „Als Kunde übernehmen?“ Wer etwas einträgt (Termin, Werkstattauftrag, Einlagerung, Rechnung, Kostenvoranschlag),
 * ohne einen Kunden aus der Kartei gewählt zu haben, wird vor dem Speichern gefragt. „Ja“: wie bisher gefunden
 * oder neu in der Kartei. „Nein“: Die Angaben gelten nur für diesen Auftrag bzw. Beleg (`kartei=nein`, siehe
 * `kundeNurFuerAuftrag`), unter Kunden erscheint nichts. Ist schon ein Kunde gewählt, wird nicht gefragt.
 */

type Antwort = "ja" | "nein";
type Offen = { name: string; was: string; fertig: (a: Antwort | null) => void };

/** Die Frage als Dialog; `fragen` liefert die Antwort oder null (zurück, nichts speichern). */
export function useKarteiFrage() {
  const [offen, setOffen] = useState<Offen | null>(null);
  const fragen = (name: string, was: string) => new Promise<Antwort | null>((fertig) => setOffen({ name, was, fertig }));
  const antworten = (a: Antwort | null) => {
    offen?.fertig(a);
    setOffen(null);
  };
  return { fragen, dialog: offen ? <KarteiDialog name={offen.name} was={offen.was} antworten={antworten} /> : null };
}

function KarteiDialog({ name, was, antworten }: { name: string; was: string; antworten: (a: Antwort | null) => void }) {
  const ja = useRef<HTMLButtonElement>(null);
  useEffect(() => {
    ja.current?.focus();
    const taste = (e: KeyboardEvent) => e.key === "Escape" && antworten(null);
    document.addEventListener("keydown", taste);
    return () => document.removeEventListener("keydown", taste);
  }, [antworten]);
  return (
    <div className="abdunkeln fixed inset-0 z-50 grid place-items-end bg-tinte/40 p-3 pb-[calc(0.75rem+env(safe-area-inset-bottom))] sm:place-items-center" onClick={() => antworten(null)}>
      <div role="dialog" aria-modal="true" aria-labelledby="kartei-frage" className="hochfahren w-full max-w-sm rounded-lg bg-flaeche p-5 shadow-xl" onClick={(e) => e.stopPropagation()}>
        <h2 id="kartei-frage" className="text-lg font-semibold">Als Kunde übernehmen?</h2>
        <p className="mt-1 text-grau">„{name}“ ist noch nicht aus der Kundenkartei gewählt. Soll die Person als Kunde gespeichert werden?</p>
        <div className="mt-4 grid gap-2">
          <button ref={ja} type="button" onClick={() => antworten("ja")} className="knopf knopf-dunkel min-h-11">
            Ja, als Kunde speichern
          </button>
          <button type="button" onClick={() => antworten("nein")} className="knopf knopf-rahmen min-h-11 whitespace-normal">
            Nein, nur für {was}
          </button>
          <button type="button" onClick={() => antworten(null)} className="min-h-10 text-sm text-grau underline">
            Zurück zum Formular
          </button>
        </div>
      </div>
    </div>
  );
}

/**
 * Für Formulare mit Name-Feld (Termin, Werkstattauftrag, Einlagerung): fragt beim Absenden, wenn ein Name
 * eingetragen und kein Kunde gewählt ist (`kunde_id` leer oder nicht vorhanden), und schickt das Formular danach
 * mit `kartei=ja|nein` erneut ab. Ändert sich der Name, wird wieder gefragt.
 */
export function KarteiFrage({ was, nameFeld = "name" }: { was: string; nameFeld?: string }) {
  const feld = useRef<HTMLInputElement>(null);
  const { fragen, dialog } = useKarteiFrage();
  const fragenRef = useRef(fragen);
  useEffect(() => {
    fragenRef.current = fragen;
  });
  useEffect(() => {
    const form = feld.current?.form;
    if (!form) return;
    const wert = (n: string) => {
      const el = form.elements.namedItem(n);
      return el instanceof HTMLInputElement ? el.value.trim() : "";
    };
    // Eigener Listener am Formular selbst: läuft vor der Form-Action von React, die ein verhindertes Absenden auslässt
    const absenden = (e: SubmitEvent) => {
      if (e.target !== form || !feld.current || feld.current.value) return;
      const name = wert(nameFeld);
      if (!name || wert("kunde_id")) return;
      e.preventDefault();
      const knopf = e.submitter instanceof HTMLElement ? e.submitter : null;
      void fragenRef.current(name, was).then((a) => {
        if (!a || !feld.current) return;
        feld.current.value = a;
        form.requestSubmit(knopf);
      });
    };
    const eingabe = (e: Event) => {
      if (feld.current && e.target instanceof HTMLInputElement && e.target.name === nameFeld) feld.current.value = "";
    };
    form.addEventListener("submit", absenden);
    form.addEventListener("input", eingabe);
    return () => {
      form.removeEventListener("submit", absenden);
      form.removeEventListener("input", eingabe);
    };
  }, [nameFeld, was]);
  return (
    <>
      <input ref={feld} type="hidden" name="kartei" defaultValue="" />
      {dialog}
    </>
  );
}
