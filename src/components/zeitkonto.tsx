import { Kacheln } from "@/components/admin/ui";
import type { Zeitkonto } from "@/lib/mitarbeiter";
import { datum } from "@/lib/format";
import { saldo, stunden } from "@/lib/zeiterfassung";

/** Soll, Ist und Saldo nebeneinander (Team-App und Personenseite). */
export function ZeitkontoKacheln({ k }: { k: Zeitkonto }) {
  const kacheln = [
    { titel: "Soll Monat", wert: k.sollMonat === null ? "–" : stunden(k.sollMonat) },
    { titel: "Ist Monat", wert: stunden(k.istMonat) },
    { titel: "Saldo Monat", wert: k.saldoMonat === null ? "–" : saldo(k.saldoMonat), rot: (k.saldoMonat ?? 0) < 0 },
    { titel: "Saldo gesamt", wert: k.saldoGesamt === null ? "–" : saldo(k.saldoGesamt), rot: (k.saldoGesamt ?? 0) < 0 },
  ];
  return (
    <div>
      <Kacheln eintraege={kacheln} />
      <p className="!mt-3 px-1 text-sm text-grau">
        {k.sollMonat === null
          ? "Kein eigener Wochenplan eingetragen, deshalb kein Soll."
          : `Soll aus dem Wochenplan, Urlaub und krank zählen als gearbeitet. Saldo bis gestern${k.seit ? `, gesamt seit ${datum(k.seit)}` : ""}.`}
      </p>
    </div>
  );
}
