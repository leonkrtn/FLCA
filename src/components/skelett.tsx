/**
 * Platzhalter, solange eine Seite lädt. Sie stehen dort, wo später der Inhalt steht, in derselben Größe,
 * damit beim Einblenden nichts springt. Die Farbe kommt aus „linie“ und passt damit hell wie dunkel.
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

/** Seitenkopf im Admin (Titel, Unterzeile, Knopf rechts) in den Maßen von <Kopf>, in der Werkstatt-App wie der Kopf dort. */
export function KopfSkelett({ knopf = true }: { knopf?: boolean }) {
  return (
    <>
      <div className="-mx-4 mb-4 hidden md:-mx-8 app:block">
        <MobilKopfSkelett zurueck />
        <div className="grid gap-3 px-4 pt-4">
          <S className="h-5 w-72 max-w-full" />
          {knopf ? <S className="h-11 w-full" /> : null}
        </div>
      </div>
      <KopfVerwaltungSkelett knopf={knopf} />
    </>
  );
}

function KopfVerwaltungSkelett({ knopf }: { knopf: boolean }) {
  return (
    <div className="mb-6 app:hidden md:mb-8">
      <div className="flex h-12 items-center justify-between gap-4">
        <S className="h-8 w-56 md:h-9" />
        {knopf ? <S className="h-12 w-40" /> : null}
      </div>
      <S className="mt-1 h-5 w-72 max-w-full" />
    </div>
  );
}

/** Tabelle im Admin, im weißen Kasten wie auf den Listenseiten, mit gleich hohen Zeilen wie <Tabelle>. */
export function TabelleSkelett({ zeilen = 8, spalten = 5 }: { zeilen?: number; spalten?: number }) {
  const breiten = ["w-24", "w-40", "w-32", "w-20", "w-16", "w-24", "w-12"];
  const reihe = (hoehe: string) =>
    Array.from({ length: spalten }, (_, i) => <S key={i} className={`${hoehe} ${breiten[i % breiten.length]} ${i === spalten - 1 ? "ml-auto" : ""}`} />);
  return (
    <div className="bg-weiss p-4 md:p-6">
      <div className="flex items-center gap-6 border-b-2 border-tinte py-2.5">{reihe("h-4")}</div>
      {Array.from({ length: zeilen }, (_, z) => (
        <div key={z} className="flex items-center gap-6 border-b border-linie py-3.5">
          {reihe("h-4")}
        </div>
      ))}
    </div>
  );
}

/** Kasten wie <Abschnitt> mit Überschrift und Zeilen darin. */
export function AbschnittSkelett({ zeilen = 3 }: { zeilen?: number }) {
  return (
    <div className="mb-8 bg-weiss p-4 md:p-6">
      <div className="mb-4 flex h-9 items-center">
        <S className="h-5 w-48" />
      </div>
      <div className="divide-y divide-linie">
        {Array.from({ length: zeilen }, (_, i) => (
          <div key={i} className="flex items-center gap-4 py-3.5">
            <S className="h-5 w-14" />
            <div className="flex-1">
              <S className="h-4 w-1/2" />
              <S className="mt-2 h-3.5 w-1/3" />
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}

/** Kopf der Handy-Apps in den Maßen von <MobilKopf>, mit „← zurück“-Zeile auf Unterseiten. */
function MobilKopfSkelett({ zurueck = false }: { zurueck?: boolean }) {
  return (
    <div className="sticky top-0 z-30 border-b border-linie bg-grund px-4 pb-3 pt-[calc(0.75rem+env(safe-area-inset-top))]">
      {zurueck ? (
        <div className="mb-1 flex h-5 items-center">
          <S className="h-3.5 w-16" />
        </div>
      ) : null}
      <div className="flex h-8 items-center">
        <S className="h-6 w-40" />
      </div>
      <div className="flex h-5 items-center">
        <S className="h-3.5 w-32" />
      </div>
    </div>
  );
}

/** Umschalter unter dem Kopf wie <MobilReiter> (Rechnungen / Kostenvoranschläge). */
function MobilReiterSkelett() {
  return (
    <div className="grid grid-cols-2 gap-1 bg-boden px-4 py-2">
      <S className="h-9" />
      <S className="h-9 opacity-50" />
    </div>
  );
}

/** Handy-Apps: Kopfzeile wie <MobilKopf>, darunter Karten wie <Karte> mit Uhrzeit, Titel, Zeile. */
export function MobilSkelett({ karten = 5, zurueck = false, reiter = false }: { karten?: number; zurueck?: boolean; reiter?: boolean }) {
  return (
    <Laedt>
      <MobilKopfSkelett zurueck={zurueck} />
      {reiter ? <MobilReiterSkelett /> : null}
      <div className="grid grid-cols-1 gap-px bg-linie">
        {Array.from({ length: karten }, (_, i) => (
          <div key={i} className="grid grid-cols-[3.5rem_minmax(0,1fr)_auto] items-center gap-3 bg-weiss px-4 py-3">
            <S className="h-5 w-11" />
            <div>
              <S className="h-4 w-3/4" />
              <S className="mt-1.5 h-3.5 w-1/2" />
            </div>
            <S className="h-5 w-16" />
          </div>
        ))}
      </div>
    </Laedt>
  );
}

/**
 * Handy-Apps, Unterseite eines Eintrags (Termin, Kunde, Auftrag, Notiz): Kopf mit „zurück“, darunter einzelne
 * Karten mit Abstand wie dort (`grid gap-2 p-2`), die erste mit Name und Knöpfen.
 */
export function MobilDetailSkelett() {
  return (
    <Laedt>
      <MobilKopfSkelett zurueck />
      <div className="grid gap-2 p-2">
        <div className="karte bg-weiss px-4 py-3">
          <S className="h-5 w-1/2" />
          <S className="mt-2 h-4 w-2/3" />
          <div className="mt-3 grid grid-cols-2 gap-2">
            <S className="h-12" />
            <S className="h-12" />
          </div>
        </div>
        {[3, 2, 4].map((zeilen, k) => (
          <div key={k} className="karte bg-weiss px-4 py-3">
            <S className="mb-3 h-4 w-28 app:hidden" />
            {Array.from({ length: zeilen }, (_, i) => (
              <S key={i} className={`mt-2 h-4 ${i % 2 ? "w-1/2" : "w-5/6"}`} />
            ))}
          </div>
        ))}
      </div>
    </Laedt>
  );
}

/** Handy-Apps, Liste aus einzelnen Karten mit Abstand (`grid gap-2 p-2`): Anfragen, Team, Offenes, Mehr. */
export function MobilKartenSkelett({ karten = 4, zurueck = false, hoehe = "h-24" }: { karten?: number; zurueck?: boolean; hoehe?: string }) {
  return (
    <Laedt>
      <MobilKopfSkelett zurueck={zurueck} />
      <div className="grid gap-2 p-2">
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

/** Suchfeld der Werkstatt-App unter dem Kopf (wie <AppSuche>). */
function SuchfeldSkelett() {
  return (
    <div className="border-b border-linie bg-boden px-4 py-2">
      <S className="h-12 w-full" />
    </div>
  );
}

/** Werkstatt-App, „Heute“: Suche, vier Zahlen, zu erledigen, Termine. */
export function HeuteSkelett() {
  return (
    <Laedt>
      <MobilKopfSkelett />
      <SuchfeldSkelett />
      <div className="grid grid-cols-2 gap-px border-b border-linie bg-linie">
        {Array.from({ length: 4 }, (_, i) => (
          <div key={i} className="bg-weiss px-4 py-2.5">
            <S className="h-4 w-2/3" />
            <S className="mt-2 h-6 w-1/2" />
            <S className="mt-2 h-4 w-3/4" />
          </div>
        ))}
      </div>
      <div className="h-11 bg-boden" />
      <div className="grid gap-px bg-linie">
        {Array.from({ length: 4 }, (_, i) => (
          <div key={i} className="flex h-12 items-center gap-4 bg-weiss px-4">
            <S className="h-5 w-5" />
            <S className="h-4 w-1/2" />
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
      <MobilKopfSkelett zurueck />
      <SuchfeldSkelett />
    </Laedt>
  );
}

/** Handy-Apps, Formular (Neu anlegen, Beleg bearbeiten): Kopf mit „zurück“, weißer Kasten mit Feldern. */
export function MobilFormularSkelett({ felder = 5 }: { felder?: number }) {
  return (
    <Laedt>
      <MobilKopfSkelett zurueck />
      <div className="grid gap-4 bg-weiss p-4">
        {Array.from({ length: felder }, (_, i) => (
          <div key={i}>
            <S className="mb-1.5 h-3.5 w-24" />
            <S className="h-12 w-full" />
          </div>
        ))}
        <S className="h-12 w-full" />
      </div>
    </Laedt>
  );
}

/** Listenseite im Admin: Kopf, Reiter, Suchfeld, Tabelle. */
export function ListeSkelett({ reiter = true, spalten = 6 }: { reiter?: boolean; spalten?: number }) {
  return (
    <Laedt>
      <KopfSkelett />
      {reiter ? (
        <div className="mb-6 flex gap-6 border-b border-linie pb-3">
          {[20, 24, 20, 16].map((b, i) => (
            <S key={i} className="h-4" style={{ width: `${b * 4}px` }} />
          ))}
        </div>
      ) : null}
      <S className="mb-4 h-11 w-full max-w-sm" />
      <TabelleSkelett spalten={spalten} />
    </Laedt>
  );
}

/** Detailseite im Admin: Zurück-Link, Kopf, links breite Kästen, rechts schmale. */
export function DetailSkelett() {
  return (
    <Laedt>
      <S className="mb-3 h-4 w-28 app:hidden" />
      <KopfSkelett />
      <div className="grid gap-x-8 lg:grid-cols-[minmax(0,1fr)_20rem]">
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
              <div className="divide-y divide-linie rounded-lg bg-weiss xl:divide-y-0 xl:bg-transparent">
                {Array.from({ length: n }, (_, i) => (
                  <div key={i} className="flex min-h-12 items-center px-4 xl:min-h-0 xl:px-3 xl:py-2">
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
      <S className="mb-3 h-4 w-28 app:hidden" />
      <KopfSkelett knopf={false} />
      <div className="mb-6 flex gap-8 md:mb-8">
        <S className="h-11 w-28" />
        <S className="h-11 w-24" />
      </div>
      <div className="xl:grid xl:grid-cols-[11rem_minmax(0,1fr)] xl:gap-8">
        <div className="mb-6 flex gap-3 border-b border-linie pb-3 xl:mb-0 xl:flex-col xl:border-b-0 xl:pb-0">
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
