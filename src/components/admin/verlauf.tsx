import { datumZeit } from "@/lib/format";

/** Verlauf eines Belegs (gestellt, gesendet, bezahlt …), Neuestes oben. Verwaltung und Werkstatt-App. */
export function Verlauf({ eintraege }: { eintraege: { text: string; erstellt_am: string }[] | null }) {
  return (
    <ul className="space-y-2 text-sm">
      {(eintraege ?? []).map((v, i) => (
        <li key={i}>
          <span className="zahlen block text-grau">{datumZeit(v.erstellt_am)}</span>
          {v.text}
        </li>
      ))}
    </ul>
  );
}
