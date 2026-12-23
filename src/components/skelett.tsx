import { KopfGrund } from "@/components/admin/kopf-grund";

/**
 * Platzhalter, solange eine Seite lädt. Sie stehen dort, wo später der Inhalt steht, in derselben Größe,
 * damit beim Einblenden nichts springt. Die Farbe steht in globals.css (`--skelett`), im schwarzen Kopf und auf der Website dunkel.
 */
export function S({ className = "", style }: { className?: string; style?: React.CSSProperties }) {
  return <div aria-hidden className={`skelett ${className}`} style={style} />;
}

/** Hülle für eine ladende Seite: Screenreader hören „Wird geladen“ statt einer Reihe leerer Kästen. */
export function Laedt({ children, className = "" }: { children: React.ReactNode; className?: string }) {
  return (
    <div role="status" aria-live="polite" className={className}>
      <span className="sr-only">Wird geladen</span>
      {children}
    </div>
  );
}

/** Seitenkopf im Admin (Titel, Knopf rechts) in den Maßen von <Kopf>, in der Werkstatt-App wie der Kopf dort. */
export function KopfSkelett({ knopf = true, band = false, zurueck = false }: { knopf?: boolean; band?: boolean; zurueck?: boolean }) {
  return (
    <>
      <div className="hidden app:block">
        <MobilKopfSkelett zurueck band={band} />
        <div className="h-4" />
        {knopf && !band ? <S className="mb-4 h-12 w-full" /> : null}
      </div>
      <div className="app:hidden">
        <div className="kopf-dunkel relative isolate">
          <KopfGrund />
          <div className="flex h-16 items-start gap-4">
            {zurueck ? <S className="h-(--knopf-h) w-(--knopf-h)" /> : null}
            <div className="flex h-(--knopf-h) flex-1 items-center">
              <S className="h-8 w-56 max-w-full" />
            </div>
            {band ? <S className="h-(--knopf-h) w-80 max-xl:hidden" /> : null}
            {knopf ? <S className="h-(--knopf-h) w-40" /> : null}
          </div>
          {band ? <div className="h-16 xl:hidden" /> : null}
        </div>
        <div aria-hidden className="bogen hidden lg:block" />
        <div className="h-6" />
      </div>
    </>
  );
}

/** Zahlen wie in <Kacheln>: weiße Karten, am Handy je zwei nebeneinander. */
export function KachelnSkelett({ zahl = 4, className = "lg:grid-cols-4" }: { zahl?: number; className?: string }) {
  return (
    <div className={`grid grid-cols-2 gap-2 md:gap-4 ${className}`}>
      {Array.from({ length: zahl }, (_, i) => (
        <div key={i} className="karte h-24 bg-weiss px-4 py-3">
          <S className="h-4 w-2/3" />
          <S className="mt-2 h-6 w-1/2" />
          <S className="mt-2 h-3 w-1/3" />
        </div>
      ))}
    </div>
  );
}

/** Tabelle im Admin, in der weißen Karte wie auf den Listenseiten, mit gleich hohen Zeilen wie <Tabelle>; in der App Einträge. */
export function TabelleSkelett({ zeilen = 8, spalten = 5 }: { zeilen?: number; spalten?: number }) {
  const breiten = ["w-24", "w-40", "w-32", "w-20", "w-16", "w-24", "w-12"];
  const reihe = Array.from({ length: spalten }, (_, i) => <S key={i} className={`h-4 ${breiten[i % breiten.length]} ${i === spalten - 1 ? "ml-auto" : ""}`} />);
  return (
    <>
      <div className="liste app:hidden">
        {Array.from({ length: zeilen + 1 }, (_, z) => (
          <div key={z} className="flex h-13 items-center gap-6 px-5">
            {reihe}
          </div>
        ))}
      </div>
      <div className="hidden app:block">
        <ZeilenSkelett zeilen={zeilen} links={false} />
      </div>
    </>
  );
}

/** Kasten wie <Abschnitt> mit Überschrift und Zeilen darin. */
export function AbschnittSkelett({ zeilen = 3 }: { zeilen?: number }) {
  return (
    <div className="mb-6">
      <div className="mb-2 flex h-9 items-center px-1">
        <S className="h-5 w-48" />
      </div>
      <div className="liste">
        {Array.from({ length: zeilen }, (_, i) => (
          <div key={i} className="flex h-14 items-center gap-4 px-5">
            <S className="h-5 w-14" />
            <div className="flex-1">
              <S className="h-4 w-1/2" />
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}

/** Kopf der Handy-Apps in den Maßen von <MobilKopf>, mit Zurück-Knopf auf Unterseiten und Band, wo es eins gibt. */
function MobilKopfSkelett({ zurueck = false, band = false }: { zurueck?: boolean; band?: boolean }) {
  return (
    <>
      <div className="kopf-dunkel kopfleiste voll-breit sticky top-0 z-30">
        <div className="flex h-full items-center gap-3">
          {zurueck ? <S className="size-11" /> : null}
          <S className="h-7 w-40" />
        </div>
      </div>
      <div className="kopf-dunkel voll-breit relative -mt-px">
        {band ? (
          <div className="kopfband flex items-start gap-2 empty:hidden">
            <S className="h-11 w-full" />
          </div>
        ) : null}
        <div aria-hidden className="absolute inset-x-0 top-[calc(100%-1px)] h-[calc(0.75rem+1px)] rounded-b-md bg-graphit" />
      </div>
      <div aria-hidden className="h-3" />
    </>
  );
}

/** Überschrift wie in <Gruppe> */
function TitelSkelett() {
  return (
    <div className="mb-2 flex h-6 items-center px-1">
      <S className="h-4 w-32" />
    </div>
  );
}

/** Liste wie `<ul className="liste">` mit Zeilen aus <Zeile>. */
function ZeilenSkelett({ zeilen, links = true }: { zeilen: number; links?: boolean }) {
  return (
    <div className="liste">
      {Array.from({ length: zeilen }, (_, i) => (
        <div key={i} className="flex h-14 items-center gap-3 px-4">
          {links ? <S className="h-4 w-12" /> : null}
          <div className="flex-1">
            <S className="h-4 w-3/4" />
            <S className="mt-1.5 h-3 w-1/2" />
          </div>
          <S className="h-6 w-16 rounded-full" />
        </div>
      ))}
    </div>
  );
}

/** Inhalt unter dem Kopf in den Abständen von <Inhalt>. */
const INHALT = "grid gap-6 px-4 pb-6 pt-4 md:px-8";

/**
 * Handy-Apps, Liste: Kopf (mit Umschalter im Band), darunter der Reihe nach, was die Seite hat: Hauptknopf (`mehr`: daneben „•••“),
 * Reiter und Suche (`felder`), dann die Gruppen mit ihrer Zeilenzahl. `titel` = Gruppen mit Überschrift.
 */
export function MobilSkelett({
  gruppen = [5],
  titel = false,
  zurueck = false,
  reiter = false,
  knopf = false,
  mehr = false,
  felder = 0,
  kacheln = 0,
  links = false,
}: {
  gruppen?: number[];
  titel?: boolean;
  zurueck?: boolean;
  reiter?: boolean;
  knopf?: boolean;
  mehr?: boolean;
  felder?: number;
  kacheln?: number;
  links?: boolean;
}) {
  return (
    <Laedt>
      <MobilKopfSkelett zurueck={zurueck} band={reiter} />
      <div className={INHALT}>
        {knopf || felder ? (
          <div className="grid gap-2">
            {knopf ? (
              <div className="flex gap-2">
                <S className="h-12 flex-1" />
                {mehr ? <S className="size-12" /> : null}
              </div>
            ) : null}
            {Array.from({ length: felder }, (_, i) => (
              <S key={i} className="h-12 w-full" />
            ))}
          </div>
        ) : null}
        {kacheln ? <KachelnSkelett zahl={kacheln} /> : null}
        {gruppen.map((zeilen, i) => (
          <div key={i}>
            {titel ? <TitelSkelett /> : null}
            <ZeilenSkelett zeilen={zeilen} links={links} />
          </div>
        ))}
      </div>
    </Laedt>
  );
}

/** Handy-Apps, Unterseite eines Eintrags (Termin, Kunde, Auftrag, Notiz): Knopfzeile, darunter Gruppen mit Zeilen. */
export function MobilDetailSkelett() {
  return (
    <Laedt>
      <MobilKopfSkelett zurueck />
      <div className={INHALT}>
        <div className="flex gap-2">
          <S className="h-12 flex-1" />
          <S className="h-12 flex-1" />
          <S className="size-12" />
        </div>
        {[2, 4].map((zeilen, k) => (
          <div key={k}>
            <TitelSkelett />
            <ZeilenSkelett zeilen={zeilen} links={false} />
          </div>
        ))}
      </div>
    </Laedt>
  );
}

/** Handy-Apps, einzelne Karten untereinander: Anfragen, Team, Offenes, Mehr. */
export function MobilKartenSkelett({ karten = 4, zurueck = false, hoehe = "h-24" }: { karten?: number; zurueck?: boolean; hoehe?: string }) {
  return (
    <Laedt>
      <MobilKopfSkelett zurueck={zurueck} />
      <div className="grid gap-2 px-4 pb-6 pt-4 md:px-8">
        {Array.from({ length: karten }, (_, i) => (
          <div key={i} className={`karte bg-weiss px-4 py-3 ${hoehe}`}>
            <S className="h-4 w-1/3" />
            <S className="mt-2 h-5 w-3/4" />
          </div>
        ))}
      </div>
    </Laedt>
  );
}

/** Werkstatt-App, „Heute“: Tage im Band, Zahlen, zu erledigen, Termine. */
export function HeuteSkelett() {
  return (
    <Laedt>
      <MobilKopfSkelett band />
      <div className={INHALT}>
        <KachelnSkelett />
        {[3, 4].map((zeilen) => (
          <div key={zeilen}>
            <TitelSkelett />
            <ZeilenSkelett zeilen={zeilen} />
          </div>
        ))}
      </div>
    </Laedt>
  );
}

/** Werkstatt-App, Suche: Kopf mit „zurück“ und Feld, darunter leer, bis jemand tippt. */
export function SucheSkelett() {
  return (
    <Laedt>
      <MobilKopfSkelett zurueck band />
    </Laedt>
  );
}

/** Handy-Apps, Formular (Neu anlegen, Beleg bearbeiten): Kopf mit „zurück“, weiße Karte mit Feldern. */
export function MobilFormularSkelett({ felder = 5, zurueck = true }: { felder?: number; zurueck?: boolean }) {
  return (
    <Laedt>
      <MobilKopfSkelett zurueck={zurueck} />
      <div className={INHALT}>
        <div className="karte grid gap-4 bg-weiss p-4">
          {Array.from({ length: felder }, (_, i) => (
            <div key={i}>
              <S className="mb-1.5 h-3.5 w-24" />
              <S className="h-12 w-full" />
            </div>
          ))}
          <S className="h-12 w-full" />
        </div>
      </div>
    </Laedt>
  );
}

/** Listenseite im Admin: Kopf, Reiter mit Suchfeld, Tabelle. */
export function ListeSkelett({ reiter = true, suche = true, band = false, spalten = 6 }: { reiter?: boolean; suche?: boolean; band?: boolean; spalten?: number }) {
  return (
    <Laedt>
      <KopfSkelett band={band} />
      <div className="mb-4 flex flex-col justify-between gap-2 md:flex-row md:gap-4">
        {reiter ? <S className="h-12 w-full md:w-96" /> : null}
        {suche ? <S className="h-12 w-full md:w-88" /> : null}
      </div>
      <TabelleSkelett spalten={spalten} />
    </Laedt>
  );
}

/** Detailseite im Admin: Kopf mit „zurück“, links breite Kästen, rechts schmale. */
export function DetailSkelett() {
  return (
    <Laedt>
      <KopfSkelett zurueck />
      <div className="spalten">
        <div>
          <AbschnittSkelett zeilen={4} />
          <AbschnittSkelett zeilen={2} />
        </div>
        <AbschnittSkelett zeilen={3} />
      </div>
    </Laedt>
  );
}

/** Einstellungen: Kopf, Suche, ab xl links die Bereiche in Gruppen und rechts die Kästen; am Handy die Liste. */
export function EinstellungenSkelett() {
  return (
    <Laedt>
      <KopfSkelett knopf={false} />
      <S className="mb-4 h-12 max-w-xl" />
      <div className="xl:grid xl:grid-cols-[12rem_minmax(0,1fr)] xl:gap-8">
        <div>
          {[4, 2, 4].map((n, g) => (
            <div key={g} className="mb-6 xl:mb-4">
              <S className="mb-2 h-3 w-24 xl:mx-3" />
              <div className="liste xl:rounded-none xl:bg-transparent">
                {Array.from({ length: n }, (_, i) => (
                  <div key={i} className="flex h-14 items-center px-4 xl:h-8 xl:px-3">
                    <S className="h-5 w-32 xl:h-4 xl:w-28" />
                  </div>
                ))}
              </div>
            </div>
          ))}
        </div>
        <div className="hidden xl:block">
          <AbschnittSkelett zeilen={4} />
          <AbschnittSkelett zeilen={3} />
        </div>
      </div>
    </Laedt>
  );
}

/** Person in der Verwaltung: Kopf mit Kennzahlen, links die Bereiche (ab xl), rechts die Kästen. */
export function PersonSkelett() {
  return (
    <Laedt>
      <KopfSkelett knopf={false} zurueck />
      <div className="xl:grid xl:grid-cols-[11rem_minmax(0,1fr)] xl:gap-8">
        <div className="mb-6 flex gap-3 xl:mb-0 xl:flex-col">
          {Array.from({ length: 6 }, (_, i) => (
            <S key={i} className="h-5 w-20 xl:my-2 xl:w-28" />
          ))}
        </div>
        <div>
          <AbschnittSkelett zeilen={7} />
          <AbschnittSkelett zeilen={3} />
        </div>
      </div>
    </Laedt>
  );
}
