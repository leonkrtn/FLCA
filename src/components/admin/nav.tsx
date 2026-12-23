"use client";

import { Gleiter, useAusklang } from "@/components/bewegung";
import Link from "@/components/ort-link";
import { Absenden } from "@/components/admin/formular";
import { usePathname, useSearchParams } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import { Kreuz, Menue, Unten, Zahnrad } from "@/components/icons";
import { Zaehler } from "@/components/admin/ui";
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

const ZEILE = "flex w-full min-w-0 items-center justify-between gap-2 whitespace-nowrap rounded-sm px-3 text-left text-[0.9375rem]";
const HOVER = "hover:bg-boden";
const RUHE = `text-tinte/85 ${HOVER} hover:text-tinte`;
const AKTIV = "bg-hell font-semibold text-graphit";

/**
 * Menü der Verwaltung, ohne Symbole (nur Einstellungen steht als Zahnrad unten, `EinstellungenSymbol`). Am großen Bildschirm in Gruppen (Kommunikation, Werkstatt, Geld, Betrieb),
 * die immer offen stehen. Ein Eintrag mit Unterseiten (Kalender und Terminliste, Ausgangs- und
 * Eingangsrechnungen …) ist selbst kein Link: Ein Klick klappt seine Unterpunkte auf und andere zu, damit nur ein
 * Bereich offen steht. Offen ist zunächst der Bereich der aktuellen Seite. Auf schmalen Bildschirmen (iPad hochkant)
 * dasselbe Menü hinter dem Knopf in der Kopfleiste (`MenueSchublade`).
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
      className={`gleit-teil ${ZEILE} ${klasse} ${aktiv ? "" : HOVER}`}
    >
      <span className="truncate">{text}</span>
      <Zaehler anzahl={anzahl} rot />
    </Link>
  );

  // Gruppen in der Reihenfolge ihres ersten Eintrags; Einträge ohne Gruppe (Übersicht) stehen oben
  const reihenfolge = [...new Set(eintraege.map((e) => e.gruppe ?? ""))];

  return (
    <Gleiter aria-label="Verwaltung" className="gleiter-menue grid gap-3 px-3">
      {reihenfolge.map((g) => {
        const liste = eintraege.filter((e) => (e.gruppe ?? "") === g && !e.nurMobil);
        if (!liste.length) return null;
        return (
          <div key={g || "oben"}>
            {g ? <p className="flex h-6 items-center px-3 text-[0.8125rem] text-grau-hell">{g}</p> : null}
            <ul className="grid gap-px">
              {liste.map((e) => {
                const kinder = e.kinder ?? [];
                if (kinder.length <= 1) return <li key={e.href}>{verweis(e.href, e.text, eintragAktiv(e), e.anzahl ?? kinder[0]?.anzahl, "h-8 font-semibold")}</li>;
                const aktiv = eintragAktiv(e);
                const zeigen = offenerEintrag === e.text;
                return (
                  <li key={e.href}>
                    <button type="button" onClick={() => setGewaehlt({ pfad, eintrag: zeigen ? null : e.text })} aria-expanded={zeigen} data-gewaehlt={(aktiv && !zeigen) || undefined} className={`gleit-teil ${ZEILE} h-8 font-semibold ${aktiv && !zeigen ? "" : HOVER}`}>
                      <span className="truncate">{e.text}</span>
                      <span className="flex items-center gap-1.5">
                        {zeigen ? null : <Zaehler anzahl={summe(kinder)} rot />}
                        <Unten className={`size-4 text-grau-hell transition-transform ${zeigen ? "rotate-180" : ""}`} />
                      </span>
                    </button>
                    {/* Immer da, zugeklappt nicht erreichbar: Nur so gleitet auch das Zuklappen */}
                    <div className="klappt" data-auf={zeigen || undefined} inert={!zeigen}>
                      <ul className="grid gap-px">
                        {kinder.map((k) => (
                          <li key={k.href}>{verweis(k.href, k.text, istAktiv(k.href), k.anzahl, "h-8 pl-6")}</li>
                        ))}
                      </ul>
                    </div>
                  </li>
                );
              })}
            </ul>
          </div>
        );
      })}
    </Gleiter>
  );
}

/**
 * Menü auf schmalen Bildschirmen (iPad hochkant): ein Knopf in der Kopfleiste, dahinter dasselbe Menü als Fläche von
 * links. Nach jedem Seitenwechsel ist es wieder zu, deshalb hängt der Zustand am Pfad.
 */
export function MenueSchublade({ children }: { children: React.ReactNode }) {
  const pfad = usePathname();
  const [offenAuf, setOffenAuf] = useState<string | null>(null);
  const offen = offenAuf === pfad;
  const { da, geht } = useAusklang(offen);
  useEffect(() => {
    if (!offen) return;
    const taste = (e: KeyboardEvent) => e.key === "Escape" && setOffenAuf(null);
    addEventListener("keydown", taste);
    return () => removeEventListener("keydown", taste);
  }, [offen]);
  return (
    <>
      <button type="button" aria-label="Menü" aria-expanded={offen} onClick={() => setOffenAuf(pfad)} className="knopf knopf-rahmen knopf-zeichen lg:hidden">
        <Menue />
      </button>
      {da ? (
        <div className="fixed inset-0 z-50 lg:hidden">
          <div aria-hidden className={`abdunkeln absolute inset-0 bg-black/60 ${geht ? "geht" : ""}`} onClick={() => setOffenAuf(null)} />
          <div role="dialog" aria-modal aria-label="Menü" inert={geht} className={`kopf-dunkel schublade-auf ${geht ? "geht" : ""} absolute inset-y-0 left-0 flex w-72 flex-col shadow-xl`}>
            <button type="button" aria-label="Menü schließen" onClick={() => setOffenAuf(null)} className="knopf knopf-rahmen knopf-zeichen absolute right-3 top-[calc(0.75rem+env(safe-area-inset-top))]">
              <Kreuz />
            </button>
            {children}
          </div>
        </div>
      ) : null}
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
      className={`relative grid size-10 shrink-0 place-items-center rounded-sm transition-colors ${aktiv ? AKTIV : RUHE}`}
    >
      <Zahnrad />
      {anzahl ? (
        <span className="zahlen absolute -right-1 -top-1 min-w-4 rounded-full bg-rot px-1 text-center text-[10px] leading-4 text-hell">{anzahl}</span>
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
  const { da, geht } = useAusklang(offen);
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
      {da ? (
        <div role="menu" inert={geht} className={`hell hochfahren ${geht ? "geht" : ""} absolute inset-x-0 bottom-full mb-2 overflow-hidden rounded bg-weiss shadow-xl`}>
          <form action={abmelden}>
            <Absenden role="menuitem" className="block h-11 w-full px-3 text-left font-semibold hover:bg-boden">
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
        className={`block h-12 w-full rounded-sm px-3 text-left text-sm leading-5 transition-colors ${offen ? "bg-boden" : "hover:bg-boden"}`}
      >
        <span className="block truncate font-semibold">{name}</span>
        <span className="block text-grau-hell">{rolle}</span>
      </button>
    </div>
  );
}
