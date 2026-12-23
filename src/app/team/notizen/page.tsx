import { Leer } from "@/components/admin/ui";
import { Ausblenden } from "@/components/admin/formular";
import { ErinnerungsMarke, NotizKnoepfe } from "@/components/admin/notizen";
import { Gruppe, Inhalt, Karte, MobilKopf } from "@/components/mobil/teile";
import { benutzerMitRecht } from "@/lib/auth";
import { type Notiz, notizenLaden } from "@/lib/notizen";
import { jetztMs } from "@/lib/zeit";

export const metadata = { title: "Erinnerungen" };

/** Team-App: Erinnerungen, die an mich gehen. Anlegen geht in der Verwaltung und der Werkstatt-App. */
export default async function TeamNotizen() {
  const b = await benutzerMitRecht("werkstatt");
  const [offen, erledigt] = await Promise.all([
    notizenLaden(b, { nurMeine: true, ansicht: "offen", limit: 100 }),
    notizenLaden(b, { nurMeine: true, ansicht: "erledigt", limit: 10 }),
  ]);
  const jetzt = jetztMs();
  // Erledigt und wieder öffnen schieben die Karte in die andere Liste: Sie verschwindet beim Tippen sofort.
  const karte = (n: Notiz) => (
    <Ausblenden key={n.id} className="grid">
      <Karte className="grid content-between">
        <div className="mb-3 flex items-start justify-between gap-3">
          <div className="min-w-0">
            <p className="font-semibold">{n.titel || "Notiz"}</p>
            {n.text ? <p className="whitespace-pre-line text-sm">{n.text}</p> : null}
            <p className="text-sm text-grau">{[n.autor?.name ? `von ${n.autor.name}` : null, n.kunde?.name, n.termin ? `Termin Nr. ${n.termin.nummer}` : null].filter(Boolean).join(" · ")}</p>
          </div>
          <span className="shrink-0">
            <ErinnerungsMarke n={n} jetzt={jetzt} />
          </span>
        </div>
        <NotizKnoepfe n={n} gross ausblenden />
      </Karte>
    </Ausblenden>
  );
  return (
    <>
      <MobilKopf titel="Erinnerungen" zurueck="/team/mehr" />
      <Inhalt>
        <Gruppe titel="Offen" anzahl={offen.length}>
          {offen.length ? (
            <div className="gleich-hoch gap-2">{offen.map(karte)}</div>
          ) : (
            <Karte>
              <Leer>Keine offenen Erinnerungen.</Leer>
            </Karte>
          )}
        </Gruppe>
        {erledigt.length ? (
          <Gruppe titel="Zuletzt erledigt">
            <div className="gleich-hoch gap-2">{erledigt.map(karte)}</div>
          </Gruppe>
        ) : null}
      </Inhalt>
    </>
  );
}
