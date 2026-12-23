"use client";

import { useActionState } from "react";
import { useAntwortInsBild } from "@/components/site/ins-bild";
import { ScheinUpload } from "@/components/site/schein-upload";
import { scheinPerLink } from "@/lib/aktionen/fahrzeugschein";
import { LEER } from "@/lib/forms";
import { abgesichert } from "@/lib/verbindung";

export function ScheinLinkFormular({ token }: { token: string }) {
  const [zustand, aktion, laeuft] = useActionState(abgesichert(scheinPerLink.bind(null, token)), LEER);
  useAntwortInsBild(zustand.status === "ok", laeuft, "schein-da");
  if (zustand.status === "ok") return <p id="schein-da" className="text-lg font-semibold" role="status">{zustand.meldung}</p>;
  return (
    <form action={aktion} className="grid gap-5">
      <ScheinUpload fehler={zustand.fehler?.schein} />
      <button type="submit" disabled={laeuft} className="knopf knopf-rot justify-self-start">
        {laeuft ? "Wird gesendet …" : "Fahrzeugschein senden"}
      </button>
      {zustand.status === "fehler" && !zustand.fehler?.schein ? <p className="text-fehler">{zustand.meldung}</p> : null}
    </form>
  );
}
