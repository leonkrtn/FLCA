"use client";

import { Suchen } from "@/components/icons";

/**
 * Suche und Filter einer Liste, überall gleich: Suchfeld mit Lupe, daneben die Auswahlfelder (`children`). Gesucht wird
 * mit Enter, eine Auswahl wirkt sofort; einen Knopf „Filtern“ braucht es deshalb nicht.
 * Unter lg füllt es die Zeile, damit es rechts mit Kopf und Liste endet.
 * GET-Formular ohne `action`, damit es auch in der Werkstatt-App auf derselben Seite bleibt.
 */
export function Suchfeld({ wert, text, versteckt, children, className = "" }: { wert?: string; /** Was man eingeben kann, z. B. „Name, Kennzeichen“; ohne: nur die Auswahlfelder */ text?: string; /** Was von der Adresse erhalten bleibt (Reiter) */ versteckt?: Record<string, string | undefined>; children?: React.ReactNode; className?: string }) {
  return (
    <form
      role="search"
      className={`flex gap-2 max-md:flex-col ${className}`}
      onChange={(e) => {
        if ((e.target as HTMLElement).tagName === "SELECT") e.currentTarget.requestSubmit();
      }}
    >
      {Object.entries(versteckt ?? {}).map(([k, w]) => (w ? <input key={k} type="hidden" name={k} value={w} /> : null))}
      {text ? (
        <span className={`relative block w-full ${children ? "md:min-w-0 md:flex-1" : "lg:w-88"}`}>
          <Suchen className="pointer-events-none absolute left-3 top-1/2 size-5 -translate-y-1/2 text-grau" />
          <input name="q" type="search" enterKeyHint="search" defaultValue={wert ?? ""} placeholder={text} aria-label={`Suche: ${text}`} className="feld pl-10" />
        </span>
      ) : null}
      {children}
    </form>
  );
}
