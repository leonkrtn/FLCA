import { Marke } from "@/components/admin/ui";
import { Zeile } from "@/components/mobil/teile";
import type { Fenster } from "@/lib/einstellungen";
import { berlinUhrzeit, minuten } from "@/lib/zeit";

type Eintrag = { von: number; bis: number; art: "auftrag" | "pause" | "frei"; titel: string; unter?: string; href?: string; stand?: React.ReactNode };

/**
 * Der eigene Tag als Liste von oben nach unten: Aufträge, Pausen zwischen den Arbeitsfenstern und Lücken, alle gleich
 * hoch. „jetzt“ markiert, was gerade dran ist. Arbeitsbeginn und Feierabend stehen in der Überschrift der Seite.
 */
export function Tagesverlauf({ fenster, auftraege, jetzt = new Date() }: { fenster: Fenster[]; auftraege: { id: string; beginn: string; ende: string; titel: string; unter?: string; stand?: React.ReactNode }[]; jetzt?: Date }) {
  if (!fenster.length && !auftraege.length) return null;
  const a = auftraege.map((t): Eintrag => ({ von: minuten(berlinUhrzeit(new Date(t.beginn))), bis: minuten(berlinUhrzeit(new Date(t.ende))) || 24 * 60, art: "auftrag", titel: t.titel, unter: t.unter, stand: t.stand, href: `/team/auftrag/${t.id}` }));
  const eintraege: Eintrag[] = [...a];
  // Pausen: Lücken zwischen zwei Arbeitsfenstern
  for (let i = 1; i < fenster.length; i++) eintraege.push({ von: minuten(fenster[i - 1][1]), bis: minuten(fenster[i][0]), art: "pause", titel: "Pause" });
  // Freie Zeit innerhalb der Arbeitszeit, in der kein Auftrag liegt (ab 30 Minuten)
  for (const [f1, f2] of fenster) {
    let start = minuten(f1);
    for (const t of a.filter((x) => x.bis > minuten(f1) && x.von < minuten(f2)).sort((x, y) => x.von - y.von)) {
      if (t.von - start >= 30) eintraege.push({ von: start, bis: t.von, art: "frei", titel: "nichts eingeplant" });
      start = Math.max(start, t.bis);
    }
    if (minuten(f2) - start >= 30) eintraege.push({ von: start, bis: minuten(f2), art: "frei", titel: "nichts eingeplant" });
  }
  eintraege.sort((x, y) => x.von - y.von || (x.art === "auftrag" ? -1 : 1));
  const jetztMin = minuten(berlinUhrzeit(jetzt));
  const uhr = (m: number) => `${String(Math.floor(m / 60) % 24).padStart(2, "0")}:${String(m % 60).padStart(2, "0")}`;

  return (
    <ol className="liste">
      {eintraege.map((e, i) => {
        const jetztHier = e.von <= jetztMin && jetztMin < e.bis;
        return (
          <Zeile
            key={i}
            href={e.href}
            links={uhr(e.von)}
            titel={<span className={e.art === "auftrag" ? "" : "font-normal text-grau"}>{e.titel}</span>}
            unter={[`bis ${uhr(e.bis)}`, e.unter].filter(Boolean).join(" · ")}
            rechts={
              <>
                {jetztHier ? <Marke ton="rot">jetzt</Marke> : null}
                {e.stand}
              </>
            }
            className={e.bis <= jetztMin ? "opacity-60" : ""}
            nutzung="Auftrag im Tag"
          />
        );
      })}
    </ol>
  );
}
