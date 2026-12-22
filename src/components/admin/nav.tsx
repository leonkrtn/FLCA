"use client";

import Link from "@/components/ort-link";
import { Absenden } from "@/components/admin/formular";
import { usePathname, useSearchParams } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import { Zahnrad } from "@/components/icons";
import { useGemerkterKalender } from "@/lib/hooks/kalender-merken";
import { useZielPfad } from "@/lib/hooks/ziel-pfad";

const KALENDER = "/admin/kalender";

/** Pfad ist der Menüpunkt selbst oder eine Unterseite davon. Nur ganze Abschnitte: „/admin/kunden“ markiert nicht „/admin/kundenbildschirm“. */
const unter = (pfad: string, href: string) => pfad === href || pfad.startsWith(`${href}/`);

// lang: Name, wenn der Punkt ohne seinen Bereich steht („Mehr“ in der Werkstatt-App)
export type NavUnterpunkt = { href: string; text: string; lang?: string; anzahl?: number };
// nurMobil: am großen Bildschirm steht der Punkt woanders (Einstellungen als Zahnrad unten im Benutzerblock)
export type NavEintrag = { href: string; text: string; anzahl?: number; gruppe?: string; nurMobil?: boolean; kinder?: NavUnterpunkt[] };

const summe = (kinder: NavUnterpunkt[]) => kinder.reduce((s, k) => s + (k.anzahl ?? 0), 0);

function Zaehler({ anzahl }: { anzahl?: number }) {
  return anzahl ? <span className="zahlen min-w-5 rounded-full bg-rot px-1.5 text-center text-[11px] leading-[18px] text-weiss">{anzahl > 99 ? "99+" : anzahl}</span> : null;
}

/**
 * Menü der Verwaltung, ohne Symbole (nur Einstellungen steht als Zahnrad unten, `EinstellungenSymbol`). Am großen Bildschirm in Gruppen (Kommunikation, Werkstatt, Geld, Betrieb),
 * die immer offen stehen. Ein Eintrag mit Unterseiten (Kalender und Terminliste, Ausgangs- und
 * Eingangsrechnungen …) ist selbst kein Link: Ein Klick klappt seine Unterpunkte auf und andere zu, damit nur ein
 * Bereich offen steht. Offen ist zunächst der Bereich der aktuellen Seite. Am Handy eine waagerechte Leiste mit
 * allen Seiten einzeln, dort gibt es kein Aufklappen.
 */
export function AdminNav({ eintraege }: { eintraege: NavEintrag[] }) {
  const [echterPfad, merken] = useZielPfad();
  const gemerkt = useGemerkterKalender();
  // Einen Termin, den man aus dem Kalender geöffnet hat (`?kal=…`), sieht man noch „im Kalender“
  // (nicht mehr, sobald man woanders hingeklickt hat und die Seite noch lädt)
  const such = useSearchParams();
  const pathname = usePathname();
  const ausKalender = such.has("kal") && echterPfad === pathname && echterPfad.startsWith("/admin/termine");
  // Die Fahrzeugakte hat keinen eigenen Menüpunkt, sie gehört zur Kartei
  const pfad = ausKalender ? KALENDER : unter(echterPfad, "/admin/fahrzeuge") ? "/admin/kunden" : echterPfad;

  const istAktiv = (href: string) => (href === "/admin" ? pfad === href : unter(pfad, href));
  const eintragAktiv = (e: NavEintrag) => istAktiv(e.href) || (e.kinder ?? []).some((k) => istAktiv(k.href));
  const ziel = (href: string) => (href === KALENDER && gemerkt ? gemerkt : href);

  // Von Hand auf- oder zugeklappt gilt nur, solange man auf derselben Seite bleibt; nach dem Wechsel steht
  // wieder der Bereich der neuen Seite offen. `null` = alles zu.
  const [gewaehlt, setGewaehlt] = useState<{ pfad: string; eintrag: string | null } | null>(null);
  const aktiverEintrag = eintraege.find((e) => (e.kinder?.length ?? 0) > 1 && eintragAktiv(e))?.text ?? null;
  const offenerEintrag = gewaehlt && gewaehlt.pfad === pfad ? gewaehlt.eintrag : aktiverEintrag;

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

      {/* Großer Bildschirm: Gruppen (immer offen) und aufklappbare Unterpunkte */}
      <nav aria-label="Verwaltung" className="hidden flex-col px-3 lg:flex">
        {reihenfolge.map((g) => {
          const liste = eintraege.filter((e) => (e.gruppe ?? "") === g && !e.nurMobil);
          if (!liste.length) return null;
          return (
            <div key={g || "oben"} className={g ? "mt-3" : ""}>
              {g ? <p className="flex h-6 items-center px-3 text-[11px] font-semibold uppercase tracking-[0.12em] text-grau-hell">{g}</p> : null}
              <ul className="grid gap-px">
                {liste.map((e) => {
                  const kinder = e.kinder ?? [];
                  if (kinder.length <= 1) {
                    return (
                      <li key={e.href} className="flex">
                        {verweis(e.href, e.text, eintragAktiv(e), e.anzahl ?? kinder[0]?.anzahl, "h-7 text-sm")}
                      </li>
                    );
                  }
                  const aktiv = eintragAktiv(e);
                  const zeigen = offenerEintrag === e.text;
                  return (
                    <li key={e.href}>
                      <button
                        type="button"
                        onClick={() => setGewaehlt({ pfad, eintrag: zeigen ? null : e.text })}
                        aria-expanded={zeigen}
                        className={`flex h-7 w-full items-center justify-between gap-3 whitespace-nowrap rounded-sm px-3 text-left text-sm font-semibold transition-colors ${
                          aktiv && !zeigen ? "bg-weiss text-tinte" : zeigen ? "text-weiss hover:bg-white/10" : "text-boden/80 hover:bg-white/10 hover:text-weiss"
                        }`}
                      >
                        <span className="truncate">{e.text}</span>
                        {zeigen ? null : <Zaehler anzahl={summe(kinder)} />}
                      </button>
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
            </div>
          );
        })}
      </nav>
    </>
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
