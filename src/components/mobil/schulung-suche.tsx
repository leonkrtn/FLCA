"use client";

import { Leer } from "@/components/admin/ui";
import { Gruppe, Karte, Zeile } from "@/components/mobil/teile";
import { useState } from "react";
import { dauerText, suchen } from "@/lib/schulung/inhalt";

export type SuchLektion = {
  id: string;
  kategorie_id: string;
  titel: string;
  kurz: string;
  inhalt: string;
  schlagwoerter: string[];
  werkzeug: string;
  dauer_min: number | null;
  video: boolean;
};

/**
 * Schulung in der Team-App: Suchfeld oben, darunter die Kategorien mit ihren Lektionen. Gesucht wird sofort
 * beim Tippen, im Handy selbst (es sind wenige Lektionen, der Text ist schon da).
 */
export function SchulungSuche({ kategorien, lektionen }: { kategorien: { id: string; name: string }[]; lektionen: SuchLektion[] }) {
  const [frage, setFrage] = useState("");
  const treffer = frage.trim() ? suchen(lektionen, frage) : null;
  return (
    <>
      <input
        type="search"
        value={frage}
        onChange={(e) => setFrage(e.target.value)}
        placeholder="Suchen, z. B. Stempeln oder Reifen"
        aria-label="Schulung durchsuchen"
        enterKeyHint="search"
        className="feld"
      />
      {treffer ? (
        treffer.length ? (
          <ul className="liste">
            {treffer.map((l) => (
              <Eintrag key={l.id} l={l} kategorie={kategorien.find((k) => k.id === l.kategorie_id)?.name} />
            ))}
          </ul>
        ) : (
          <Karte>
            <Leer>Nichts gefunden zu „{frage.trim()}“.</Leer>
          </Karte>
        )
      ) : (
        <>
          {kategorien.map((k) => {
            const hier = lektionen.filter((l) => l.kategorie_id === k.id);
            return hier.length ? (
              <Gruppe key={k.id} titel={k.name} anzahl={hier.length}>
                <ul className="liste">
                  {hier.map((l) => (
                    <Eintrag key={l.id} l={l} />
                  ))}
                </ul>
              </Gruppe>
            ) : null;
          })}
          {!lektionen.length ? (
            <Karte>
              <Leer>Noch keine Lektionen. Die Werkstatt stellt sie nach und nach ein.</Leer>
            </Karte>
          ) : null}
        </>
      )}
    </>
  );
}

function Eintrag({ l, kategorie }: { l: SuchLektion; kategorie?: string }) {
  return <Zeile href={`/team/schulung/${l.id}`} titel={l.titel} unter={[kategorie, l.kurz].filter(Boolean).join(" · ")} rechts={<span className="zahlen text-sm text-grau">{[l.video ? "Video" : "", dauerText(l.dauer_min)].filter(Boolean).join(" · ")}</span>} pfeil />;
}
