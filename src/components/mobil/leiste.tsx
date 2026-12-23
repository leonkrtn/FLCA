"use client";

import Link from "@/components/ort-link";
import { usePathname } from "next/navigation";
import { useEffect, useId, useRef, useState } from "react";
import { useAusklang } from "@/components/bewegung";
import { Kreuz } from "@/components/icons";
import { useZielPfad } from "@/lib/hooks/ziel-pfad";

export type MenueEintrag = { href: string; text: string };

export type Tab = {
  href: string;
  text: string;
  icon: React.ReactNode;
  anzahl?: number;
  /** Weitere Pfade, unter denen der Tab als aktiv gilt (z. B. Kostenvoranschläge unter „Rechnungen“) */
  auch?: string[];
  /** Statt direkt zu springen, öffnet der Tab eine kurze Auswahl über sich (das „+“). */
  menue?: MenueEintrag[];
};

/** Untere Tab-Leiste der Handy-Apps, mit Abstand für den Home-Balken des iPhones. */
export function TabLeiste({ tabs }: { tabs: Tab[] }) {
  const [pfad, merken] = useZielPfad();
  // Das Menü gehört zur Seite, auf der es geöffnet wurde: Nach jedem Seitenwechsel (auch Zurück-Geste) ist es zu.
  const echterPfad = usePathname();
  const [offenAuf, setOffenAuf] = useState<string | null>(null);
  const offen = offenAuf === echterPfad;
  const setOffen = (o: boolean) => setOffenAuf(o ? echterPfad : null);
  const { da, geht } = useAusklang(offen);
  const istAktiv = (t: Tab) => [t.href, ...(t.auch ?? [])].some((h) => h === pfad || (h.split("/").length > 2 && pfad.startsWith(`${h}/`)));
  return (
    <>
      {da ? (
        // Abdunklung unter der Leiste: Tippen daneben schließt, das „+“ (jetzt ×) bleibt bedienbar.
        <div aria-hidden className={`abdunkeln ${geht ? "geht" : ""} fixed inset-0 z-30 bg-black/45`} onClick={() => setOffen(false)} />
      ) : null}
      <nav
        aria-label="Bereiche"
        // Unter der Leiste läuft ihre Farbe weiter (after:), damit beim Nachfedern am Seitenende nichts hell durchscheint.
        className="fixed inset-x-0 bottom-0 z-40 bg-leiste pb-[env(safe-area-inset-bottom)] text-grau shadow-[0_-1px_0_var(--color-linie)] after:absolute after:inset-x-0 after:top-full after:h-32 after:bg-inherit"
      >
        <div className="mx-auto grid h-(--leiste-h) max-w-xl px-1" style={{ gridTemplateColumns: `repeat(${tabs.length}, minmax(0, 1fr))` }}>
          {tabs.map((t) => {
            const aktiv = istAktiv(t);
            if (t.menue) {
              return <MenueTab key={t.href} tab={t} offen={offen} setOffen={setOffen} onWahl={(href, ev) => merken(href, ev)} />;
            }
            return (
              <Link
                key={t.href}
                href={t.href}
                onClick={(ev) => merken(t.href, ev)}
                // Ab hier zählt der Weg für „← zurück“ neu (`VerlaufMerken`)
                data-tab=""
                aria-current={aktiv ? "page" : undefined}
                className={`relative flex flex-col items-center justify-center gap-1 text-[11px] font-semibold leading-4 transition-colors ${aktiv ? "text-rot" : ""}`}
              >
                {t.icon}
                <span className="max-w-full truncate">{t.text}</span>
                {t.anzahl ? <span className="zahlen absolute left-[calc(50%+0.5rem)] top-1 h-[18px] min-w-[18px] rounded-full bg-rot px-1 text-center leading-[18px] text-hell ring-2 ring-leiste">{t.anzahl}</span> : null}
              </Link>
            );
          })}
        </div>
      </nav>
    </>
  );
}

/**
 * Das „+“: öffnet eine schmale Liste direkt darüber (rechtsbündig, es steht am rechten Rand), das Zeichen wird zum ×. Schließt bei Tipp daneben,
 * mit Escape, nach der Wahl und bei jedem Seitenwechsel (siehe offenAuf in TabLeiste). Fokus springt auf den ersten Eintrag, damit
 * es auch mit Tastatur und VoiceOver geht.
 */
function MenueTab({
  tab,
  offen,
  setOffen,
  onWahl,
}: {
  tab: Tab;
  offen: boolean;
  setOffen: (o: boolean) => void;
  onWahl: (href: string, ev: React.MouseEvent) => void;
}) {
  const id = useId();
  const { da, geht } = useAusklang(offen);
  const liste = useRef<HTMLUListElement>(null);
  const knopf = useRef<HTMLButtonElement>(null);

  useEffect(() => {
    if (!offen) return;
    liste.current?.querySelector<HTMLAnchorElement>("a")?.focus({ preventScroll: true });
    const taste = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        setOffen(false);
        knopf.current?.focus();
      }
    };
    addEventListener("keydown", taste);
    return () => removeEventListener("keydown", taste);
    // setOffen wechselt mit jedem Rendern, gemeint ist nur das Öffnen.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [offen]);

  return (
    <div className="relative flex">
      {da ? (
        <ul
          inert={geht}
          id={id}
          ref={liste}
          aria-label={tab.text}
          className={`hochfahren ${geht ? "geht" : ""} liste absolute bottom-full right-1 mb-3 w-56 text-tinte shadow-xl`}
        >
          {tab.menue!.map((m) => (
            <li key={m.href}>
              <Link
                href={m.href}
                onClick={(ev) => {
                  onWahl(m.href, ev);
                  setOffen(false);
                }}
                className="flex min-h-12 items-center px-4 text-[15px] font-semibold active:bg-papier"
              >
                {m.text}
              </Link>
            </li>
          ))}
        </ul>
      ) : null}
      <button
        ref={knopf}
        type="button"
        onClick={() => setOffen(!offen)}
        aria-expanded={offen}
        aria-controls={offen ? id : undefined}
        aria-label={offen ? "Schließen" : "Neu anlegen"}
        className="relative flex w-full items-center justify-center"
      >
        <span className={`flex size-12 items-center justify-center rounded-full bg-rot text-hell transition-transform duration-(--dauer) ease-(--ease-feder) ${offen ? "rotate-90" : ""}`}>
          {offen ? <Kreuz className="size-5" /> : tab.icon}
        </span>
      </button>
    </div>
  );
}
