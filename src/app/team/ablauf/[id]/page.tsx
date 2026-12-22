import Link from "@/components/ort-link";
import { notFound } from "next/navigation";
import { Abschliessen, Checkliste, KommentarFormular, PunkteErgaenzen } from "@/components/ablauf";
import { Karte, MobilKopf } from "@/components/mobil/teile";
import { darfPlan, kommentareLaden, planLaden, planNummer, punktAnsicht, punkteLaden } from "@/lib/ablauf/daten";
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
      <MobilKopf
        titel={p.titel}
        unter={`${planNummer(p)} · ${punkte.length - offen} von ${punkte.length} erledigt`}
        zurueck={t ? `/team/auftrag/${t.id}` : "/team"}
      />
      <div className="grid gap-2 p-2">
        {t ? (
          <Karte href={["bestaetigt", "erledigt"].includes(t.status) && t.beginn ? `/team/auftrag/${t.id}` : undefined}>
            <p className="zahlen font-semibold">{t.fahrzeug?.kennzeichen ?? "ohne Kennzeichen"}</p>
            <p className="text-sm">{[t.fahrzeug?.marke_modell, t.leistung_name].filter(Boolean).join(" · ")}</p>
            {t.beginn ? <p className="zahlen text-sm text-grau">{datumKurzText(t.beginn)}, {zeit(t.beginn)} Uhr</p> : null}
          </Karte>
        ) : null}
        {p.hinweis ? (
          <Karte>
            <p className="text-sm text-grau">Hinweis vom Büro</p>
            <p className="whitespace-pre-line">{p.hinweis}</p>
          </Karte>
        ) : null}
        {p.erledigt_am ? (
          <p className="bg-kreide px-4 py-3 font-semibold">
            Abgeschlossen {datumZeit(p.erledigt_am)}
            {p.abschluss?.name ? ` von ${p.abschluss.name}` : ""}
          </p>
        ) : null}

        <Karte>
          <h2 className="font-semibold">Zu tun</h2>
          <Checkliste punkte={punkte.map((x) => punktAnsicht(x, b.id))} aendern={aendern} />
        </Karte>
        {aendern ? (
          <Karte>
            <PunkteErgaenzen planId={p.id} />
          </Karte>
        ) : null}

        <h2 className="px-2 pt-4 font-semibold">Kommentare</h2>
        {kommentare.map((k) => (
          <Karte key={k.id}>
            <p className="whitespace-pre-line">{k.text}</p>
            <p className="text-xs text-grau">
              {k.profil?.name ?? "?"} · {datumZeit(k.erstellt_am)}
            </p>
          </Karte>
        ))}
        {aendern ? (
          <Karte>
            <KommentarFormular planId={p.id} />
          </Karte>
        ) : !kommentare.length ? (
          <p className="px-2 text-grau">Keine Kommentare.</p>
        ) : null}

        {!p.erledigt_am ? (
          <div className="px-2 pt-4">
            <Abschliessen planId={p.id} offen={offen} />
          </div>
        ) : null}
        {darf(b.rolle, "termine") ? (
          <Link href={`/app/ablaufplaene/${p.id}`} className="px-2 py-3 text-sm text-grau underline">
            In der Werkstatt-App öffnen (Drucken, Blatt einscannen)
          </Link>
        ) : null}
      </div>
    </>
  );
}
