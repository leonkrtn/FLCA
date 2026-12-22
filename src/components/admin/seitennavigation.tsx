import Link from "@/components/ort-link";

export const PRO_SEITE = 100;
export function seiteVon(wert?: string) {
  const seite = Number(wert);
  return Number.isInteger(seite) && seite > 0 && seite <= 1_000_000 ? seite : 1;
}

export function Seitennavigation({ seite, anzahl, filter }: { seite: number; anzahl: number; filter: Record<string, string> }) {
  const letzte = Math.max(1, Math.ceil(anzahl / PRO_SEITE));
  if (letzte === 1 && seite === 1) return null;
  const href = (n: number) => "?" + new URLSearchParams({ ...filter, seite: String(n) });
  return (
    <nav aria-label="Ergebnisse" className="my-4 flex flex-wrap items-center justify-between gap-3">
      {seite > 1 ? <Link className="knopf knopf-rahmen" href={href(Math.min(letzte, seite - 1))}>Zurück</Link> : null}
      <span>{anzahl} Treffer · Seite {seite} von {letzte}</span>
      {seite < letzte ? <Link className="knopf knopf-rahmen" href={href(seite + 1)}>Weiter</Link> : null}
    </nav>
  );
}
