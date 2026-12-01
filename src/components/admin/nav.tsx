"use client";

import Link from "next/link";
import { Absenden } from "@/components/admin/formular";
import { usePathname, useSearchParams } from "next/navigation";
import { useEffect, useMemo, useRef, useState, useSyncExternalStore } from "react";
import { Bildschirm, Brief, Glocke, Winkel, Zahnrad } from "@/components/icons";
import { useGemerkterKalender } from "@/lib/hooks/kalender-merken";
import { useZielPfad } from "@/lib/hooks/ziel-pfad";

const KALENDER = "/admin/kalender";

/** Pfad ist der Menüpunkt selbst oder eine Unterseite davon. Nur ganze Abschnitte: „/admin/kunden“ markiert nicht „/admin/kundenbildschirm“. */
const unter = (pfad: string, href: string) => pfad === href || pfad.startsWith(`${href}/`);

// nurMobil: am großen Bildschirm steht der Punkt woanders (Einstellungen als Zahnrad unten im Benutzerblock)
export type NavUnterpunkt = { href: string; text: string; anzahl?: number };
export type NavEintrag = { href: string; text: string; anzahl?: number; gruppe?: string; nurMobil?: boolean; kinder?: NavUnterpunkt[] };

/** Gruppen, die zu Beginn eingeklappt sind (selten gebraucht); enthalten sie die offene Seite, gehen sie auf. */
const ZU_START = ["Betrieb"];
const SPEICHER = "admin-menue-gruppen";

// Zustand der Gruppen im Browser-Speicher; gelesen über useSyncExternalStore (der Server kennt ihn nicht).
function gespeicherteGruppen(): string {
  try {
    return localStorage.getItem(SPEICHER) ?? "{}";
  } catch {
    return "{}";
  }
}

function gruppenAbonnieren(neu: () => void) {
  window.addEventListener(SPEICHER, neu);
  return () => window.removeEventListener(SPEICHER, neu);
}

const summe = (kinder: NavUnterpunkt[]) => kinder.reduce((s, k) => s + (k.anzahl ?? 0), 0);

function Zaehler({ anzahl }: { anzahl?: number }) {
  return anzahl ? <span className="zahlen min-w-5 rounded-full bg-rot px-1.5 text-center text-[11px] leading-[18px] text-weiss">{anzahl}</span> : null;
}

/**
 * Menü der Verwaltung. Am großen Bildschirm in Gruppen (Werkstatt, Geld, Betrieb), jede Gruppe auf- und
 * zuklappbar (gemerkt im Browser); Einträge mit Unterseiten (Kalender und Terminliste, Ausgangs- und
 * Eingangsrechnungen …) zeigen diese darunter, sobald man in dem Bereich ist oder den Winkel antippt. Am Handy
 * eine waagerechte Leiste mit allen Seiten einzeln, dort gibt es kein Aufklappen.
 */
export function AdminNav({ eintraege }: { eintraege: NavEintrag[] }) {
  const [echterPfad, merken] = useZielPfad();
  const gemerkt = useGemerkterKalender();
  // Einen Termin, den man aus dem Kalender geöffnet hat (`?kal=…`), sieht man noch „im Kalender“
  // (nicht mehr, sobald man woanders hingeklickt hat und die Seite noch lädt)
  const such = useSearchParams();
  const pathname = usePathname();
  const ausKalender = such.has("kal") && echterPfad === pathname && echterPfad.startsWith("/admin/termine");
  const pfad = ausKalender ? KALENDER : echterPfad;
  const gespeichert = useSyncExternalStore(gruppenAbonnieren, gespeicherteGruppen, () => "{}");
  // Ohne Browser-Speicher (privates Fenster) gilt das Auf- und Zuklappen bis zum Neuladen
  const [lokal, setLokal] = useState<Record<string, boolean>>({});
  const gruppen = useMemo<Record<string, boolean>>(() => {
    try {
      return { ...(JSON.parse(gespeichert) as Record<string, boolean>), ...lokal };
    } catch {
      return lokal;
    }
  }, [gespeichert, lokal]);
  const [aufgeklappt, setAufgeklappt] = useState<Record<string, boolean>>({});

  const istAktiv = (href: string) => (href === "/admin" ? pfad === href : unter(pfad, href));
  const eintragAktiv = (e: NavEintrag) => istAktiv(e.href) || (e.kinder ?? []).some((k) => istAktiv(k.href));
  const ziel = (href: string) => (href === KALENDER && gemerkt ? gemerkt : href);
  const gruppeOffen = (g: string) => gruppen[g] ?? (!ZU_START.includes(g) || eintraege.some((e) => e.gruppe === g && eintragAktiv(e)));
  const gruppeSchalten = (g: string) => {
    const neu = { ...gruppen, [g]: !gruppeOffen(g) };
    setLokal(neu);
    try {
      localStorage.setItem(SPEICHER, JSON.stringify(neu));
      window.dispatchEvent(new Event(SPEICHER));
    } catch {
      // ohne Speicher gilt es nur bis zum Neuladen
    }
  };

  const verweis = (href: string, text: string, aktiv: boolean, anzahl: number | undefined, klasse: string) => (
    <Link
      key={href}
      href={ziel(href)}
      onClick={(ev) => merken(ziel(href), ev)}
      aria-current={aktiv ? "page" : undefined}
      className={`flex min-w-0 flex-1 items-center justify-between gap-3 whitespace-nowrap rounded-sm px-3 font-semibold transition-colors ${klasse} ${
        aktiv ? "bg-weiss text-tinte" : "text-boden/80 hover:bg-white/10 hover:text-weiss"
      }`}
    >
      <span className="truncate">{text}</span>
      <Zaehler anzahl={anzahl} />
    </Link>
  );

  // Gruppen in der Reihenfolge ihres ersten Eintrags; Einträge ohne Gruppe (Übersicht) stehen oben
  const reihenfolge = [...new Set(eintraege.map((e) => e.gruppe ?? ""))];

  return (
    <>
      {/* Handy: waagerecht, jede Seite einzeln */}
      <nav aria-label="Verwaltung" className="flex gap-0.5 quer-scrollen px-3 pb-1 lg:hidden">
        {eintraege.flatMap((e) => (e.kinder?.length ? e.kinder : [e])).map((k) => verweis(k.href, k.text, istAktiv(k.href), k.anzahl, "flex-none py-1.5 text-sm"))}
      </nav>

      {/* Großer Bildschirm: Gruppen und Unterpunkte */}
      <nav aria-label="Verwaltung" className="hidden flex-col px-3 lg:flex">
        {reihenfolge.map((g) => {
          const liste = eintraege.filter((e) => (e.gruppe ?? "") === g && !e.nurMobil);
          if (!liste.length) return null;
          const offen = !g || gruppeOffen(g);
          const verdeckt = offen ? 0 : liste.reduce((s, e) => s + (e.anzahl ?? 0) + summe(e.kinder ?? []), 0);
          return (
            <div key={g || "oben"} className={g ? "mt-2.5" : ""}>
              {g ? (
                <button
                  type="button"
                  onClick={() => gruppeSchalten(g)}
                  aria-expanded={offen}
                  className="flex h-6 w-full items-center justify-between gap-2 rounded-sm px-3 text-[11px] font-semibold uppercase tracking-[0.12em] text-grau-hell hover:text-weiss"
                >
                  <span className="flex items-center gap-1">
                    {g}
                    <Winkel className={`size-3.5 transition-transform ${offen ? "" : "-rotate-90"}`} />
                  </span>
                  {verdeckt ? <Zaehler anzahl={verdeckt} /> : null}
                </button>
              ) : null}
              {offen ? (
                <ul className="grid gap-px">
                  {liste.map((e) => {
                    const kinder = e.kinder ?? [];
                    const mitUnter = kinder.length > 1;
                    const aktiv = eintragAktiv(e);
                    const zeigen = mitUnter && (aufgeklappt[e.href] ?? aktiv);
                    return (
                      <li key={e.href}>
                        <div className="flex items-center">
                          {verweis(e.href, e.text, mitUnter ? aktiv && !zeigen : aktiv, mitUnter && !zeigen ? summe(kinder) : (e.anzahl ?? (kinder.length === 1 ? kinder[0].anzahl : undefined)), "h-7 text-sm")}
                          {mitUnter ? (
                            <button
                              type="button"
                              onClick={() => setAufgeklappt((a) => ({ ...a, [e.href]: !zeigen }))}
                              aria-expanded={zeigen}
                              aria-label={`${e.text}: Unterseiten ${zeigen ? "zuklappen" : "aufklappen"}`}
                              className="ml-0.5 grid size-7 shrink-0 place-items-center rounded-sm text-grau-hell hover:bg-white/10 hover:text-weiss"
                            >
                              <Winkel className={`size-4 transition-transform ${zeigen ? "" : "-rotate-90"}`} />
                            </button>
                          ) : null}
                        </div>
                        {zeigen ? (
                          <ul className="mb-1 ml-3 mt-px grid gap-px border-l border-white/10 pl-1.5">
                            {kinder.map((k) => (
                              <li key={k.href} className="flex">
                                {verweis(k.href, k.text, istAktiv(k.href), k.anzahl, "h-6 text-[13px]")}
                              </li>
                            ))}
                          </ul>
                        ) : null}
                      </li>
                    );
                  })}
                </ul>
              ) : null}
            </div>
          );
        })}
      </nav>
    </>
  );
}

/**
 * Posteingänge statt Arbeitsbereiche: Erinnerungen, Mail und was Kunden am Kundenbildschirm eingetragen haben,
 * als Symbole mit Zähler oben neben dem Logo.
 */
export function KopfSymbole({ eintraege }: { eintraege: { href: string; text: string; anzahl?: number; symbol: "glocke" | "brief" | "bildschirm" }[] }) {
  const [pfad, merken] = useZielPfad();
  const symbole = { glocke: Glocke, brief: Brief, bildschirm: Bildschirm };
  return (
    <div className="flex items-center gap-0.5">
      {eintraege.map((e) => {
        const Symbol = symbole[e.symbol];
        const aktiv = unter(pfad, e.href);
        return (
          <Link
            key={e.href}
            href={e.href}
            onClick={(ev) => merken(e.href, ev)}
            aria-current={aktiv ? "page" : undefined}
            aria-label={e.anzahl ? `${e.text}, ${e.anzahl} neu` : e.text}
            title={e.text}
            className={`relative grid size-9 shrink-0 place-items-center rounded-sm transition-colors ${aktiv ? "bg-weiss text-tinte" : "text-boden/80 hover:bg-white/10 hover:text-weiss"}`}
          >
            <Symbol />
            {e.anzahl ? (
              <span className="zahlen absolute -right-1 -top-1 min-w-4 rounded-full bg-rot px-1 text-center text-[10px] leading-4 text-weiss">{e.anzahl > 99 ? "99+" : e.anzahl}</span>
            ) : null}
          </Link>
        );
      })}
    </div>
  );
}

/** Einstellungen am großen Bildschirm: nur das Zahnrad unten rechts im Benutzerblock, mit Fehlerzähler als Badge. */
export function EinstellungenSymbol({ href, anzahl }: { href: string; anzahl?: number }) {
  const [pfad, merken] = useZielPfad();
  const aktiv = unter(pfad, href);
  return (
    <Link
      href={href}
      onClick={(ev) => merken(href, ev)}
      aria-current={aktiv ? "page" : undefined}
      aria-label={anzahl ? `Einstellungen, ${anzahl} offene Fehler` : "Einstellungen"}
      title="Einstellungen"
      className={`relative grid size-9 shrink-0 place-items-center rounded-sm transition-colors ${
        aktiv ? "bg-weiss text-tinte" : "text-boden/80 hover:bg-white/10 hover:text-weiss"
      }`}
    >
      <Zahnrad />
      {anzahl ? (
        <span className="zahlen absolute -right-1 -top-1 min-w-4 rounded-full bg-rot px-1 text-center text-[10px] leading-4 text-weiss">{anzahl}</span>
      ) : null}
    </Link>
  );
}

/**
 * Benutzerblock unten in der Leiste: Ein Klick auf Name und Rolle öffnet nach oben ein kleines Menü mit
 * „Abmelden“. So steht Abmelden nicht offen im Menü, wo man es aus Versehen trifft.
 */
export function KontoMenue({ name, rolle, abmelden }: { name: string; rolle: string; abmelden: () => Promise<void> }) {
  const [offen, setOffen] = useState(false);
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (!offen) return;
    const zu = (e: Event) => {
      if (e instanceof KeyboardEvent ? e.key === "Escape" : !ref.current?.contains(e.target as Node)) setOffen(false);
    };
    document.addEventListener("pointerdown", zu);
    document.addEventListener("keydown", zu);
    return () => {
      document.removeEventListener("pointerdown", zu);
      document.removeEventListener("keydown", zu);
    };
  }, [offen]);
  return (
    <div ref={ref} className="relative min-w-0 flex-1">
      {offen ? (
        <div role="menu" className="absolute inset-x-0 bottom-full mb-2 overflow-hidden rounded-md bg-weiss py-1 text-tinte shadow-xl">
          <form action={abmelden}>
            <Absenden role="menuitem" className="block w-full px-3 py-2 text-left font-semibold hover:bg-boden">
              Abmelden
            </Absenden>
          </form>
        </div>
      ) : null}
      <button
        type="button"
        aria-haspopup="menu"
        aria-expanded={offen}
        onClick={() => setOffen((o) => !o)}
        className={`-mx-2 -my-1 block w-[calc(100%+1rem)] rounded-sm px-2 py-1 text-left transition-colors ${offen ? "bg-white/10" : "hover:bg-white/10"}`}
      >
        <span className="block truncate font-semibold text-weiss">{name}</span>
        <span className="block text-grau-hell">{rolle}</span>
      </button>
    </div>
  );
}
