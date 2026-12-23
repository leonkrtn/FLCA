import { Klappe } from "@/components/mobil/klappe";
import { Hinweis, Leer } from "@/components/admin/ui";
import Link from "@/components/ort-link";
import { notFound } from "next/navigation";
import { Abschliessen, Checkliste, KommentarFormular, PunkteErgaenzen } from "@/components/ablauf";
import { Gruppe, Inhalt, Karte, MobilKopf, Zeile } from "@/components/mobil/teile";
import { darfPlan, kommentareLaden, planLaden, punktAnsicht, punkteLaden } from "@/lib/ablauf/daten";
import { benutzerMitRecht } from "@/lib/auth";
import { datumKurzText, datumZeit, zeit } from "@/lib/format";
import { darf } from "@/lib/rollen";

export const metadata = { title: "Ablaufplan" };

/**
 * Ablaufplan in der Team-App: Punkte abhaken (mit Name und Uhrzeit), Fotos je Punkt, Punkte ergänzen,
 * Kommentare und am Ende abschließen. Mitarbeiter sehen nur Pläne, an denen sie arbeiten.
 */
export default async function TeamAblauf({ params }: { params: Promise<{ id: string }> }) {
  const b = await benutzerMitRecht("werkstatt");
  const { id } = await params;
  const p = await planLaden(id);
  if (!p || !darfPlan(b, p)) notFound();
  const [punkte, kommentare] = await Promise.all([punkteLaden(p.id), kommentareLaden(p.id)]);
  const aendern = !p.erledigt_am || darf(b.rolle, "termine");
  const offen = punkte.filter((x) => !x.erledigt_am).length;
  const t = p.termin;

  return (
    <>
      <MobilKopf titel={p.titel} zurueck={t ? `/team/auftrag/${t.id}` : "/team"} />
      <Inhalt>
        {t || p.hinweis || p.erledigt_am ? (
          <div className="grid gap-2">
            {p.erledigt_am ? (
              <Hinweis ton="ok">
                Abgeschlossen {datumZeit(p.erledigt_am)}
                {p.abschluss?.name ? ` von ${p.abschluss.name}` : ""}
              </Hinweis>
            ) : null}
            {p.hinweis ? (
              <Hinweis>
                <span className="font-semibold">Vom Büro:</span> <span className="whitespace-pre-line">{p.hinweis}</span>
              </Hinweis>
            ) : null}
            {t ? (
              <ul className="liste">
                <Zeile
                  href={["bestaetigt", "erledigt"].includes(t.status) && t.beginn ? `/team/auftrag/${t.id}` : undefined}
                  titel={[t.fahrzeug?.kennzeichen ?? "ohne Kennzeichen", t.fahrzeug?.marke_modell].filter(Boolean).join(" · ")}
                  unter={[t.beginn ? `${datumKurzText(t.beginn)}, ${zeit(t.beginn)} Uhr` : "", t.leistung_name].filter(Boolean).join(" · ")}
                  pfeil
                  nutzung="Auftrag zum Ablaufplan"
                />
              </ul>
            ) : null}
          </div>
        ) : null}

        <Gruppe titel="Zu tun" rechts={<span className="zahlen">{punkte.length - offen} von {punkte.length} erledigt</span>}>
          <Karte>
            <Checkliste punkte={punkte.map((x) => punktAnsicht(x, b.id))} aendern={aendern} />
          </Karte>
          <div className="mt-2 grid gap-2">
            {!p.erledigt_am ? <Abschliessen planId={p.id} offen={offen} /> : null}
            {aendern ? (
              <Klappe id="punkte-neu" titel="Punkte hinzufügen">
                <PunkteErgaenzen planId={p.id} />
              </Klappe>
            ) : null}
          </div>
        </Gruppe>

        <Gruppe titel="Kommentare">
          <Karte>
            {kommentare.length ? (
              <ul className="grid gap-3">
                {kommentare.map((k) => (
                  <li key={k.id}>
                    <p className="whitespace-pre-line">{k.text}</p>
                    <p className="text-sm text-grau">
                      {k.profil?.name ?? "?"} · {datumZeit(k.erstellt_am)}
                    </p>
                  </li>
                ))}
              </ul>
            ) : null}
            {aendern ? (
              <div className={kommentare.length ? "mt-4" : ""}>
                <KommentarFormular planId={p.id} />
              </div>
            ) : !kommentare.length ? (
              <Leer>Keine Kommentare.</Leer>
            ) : null}
          </Karte>
        </Gruppe>
        {darf(b.rolle, "termine") ? (
          <Link href={`/app/ablaufplaene/${p.id}`} className="knopf knopf-rahmen">
            Drucken oder Blatt einscannen
          </Link>
        ) : null}
      </Inhalt>
    </>
  );
}
