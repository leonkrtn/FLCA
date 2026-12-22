import Link from "@/components/ort-link";
import { notFound } from "next/navigation";
import { Kopf, Marke, Seitenleiste } from "@/components/admin/ui";
import { DateiKnopf } from "@/components/mobil/datei-knopf";
import { StatusMarke } from "@/components/geraete/teile";
import { benutzerMitRecht } from "@/lib/auth";
import { einstellungen } from "@/lib/einstellungen";
import { akteLaden } from "@/lib/geraete/daten";
import { pruefgerecht } from "@/lib/geraete/regeln";
import { berlinDatum } from "@/lib/zeit";
import { Dokumente, Finanzen, Instandhaltung, Software, Stammdaten, Uebersicht, Verlauf, Vertraege } from "./bereiche";

type Bereich = "uebersicht" | "stammdaten" | "finanzen" | "instandhaltung" | "software" | "vertraege" | "dokumente" | "verlauf";

export async function generateMetadata({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const a = await akteLaden(id).catch(() => null);
  return { title: a ? `${a.geraet.name} · ${a.geraet.inventarnummer}` : "Gerät" };
}

export default async function GeraetSeite({ params, searchParams }: { params: Promise<{ id: string }>; searchParams: Promise<{ bereich?: string }> }) {
  await benutzerMitRecht("geraete");
  const { id } = await params;
  const sp = await searchParams;
  const [akte, e] = await Promise.all([akteLaden(id), einstellungen()]);
  if (!akte) notFound();
  const g = akte.geraet;
  const heute = berlinDatum();
  const offen = akte.stoerungen.filter((s) => !s.behoben_am);
  const ueberfaellig = akte.aufgaben.filter((a) => a.aktiv && a.art !== "pflege" && a.naechste_am < heute).length;
  const base = `/admin/geraete/${id}`;
  const eintraege: { schluessel: Bereich; text: string; anzahl?: number }[] = [
    { schluessel: "uebersicht", text: "Übersicht", anzahl: offen.length },
    { schluessel: "stammdaten", text: "Stammdaten" },
    { schluessel: "finanzen", text: "Anschaffung und Kosten" },
    { schluessel: "instandhaltung", text: "Prüfung und Wartung", anzahl: ueberfaellig },
    { schluessel: "software", text: "Software" },
    { schluessel: "vertraege", text: "Verträge" },
    { schluessel: "dokumente", text: e.geraete.unterweisung && g.unterweisung_monate ? "Dokumente, Unterweisung" : "Dokumente" },
    { schluessel: "verlauf", text: "Verlauf" },
  ];
  const bereich: Bereich = eintraege.find((x) => x.schluessel === sp.bereich)?.schluessel ?? "uebersicht";
  const link = (x: Bereich) => (x === "uebersicht" ? base : `${base}?bereich=${x}`);
  const bei = akte.ausgaben.find((x) => !x.zurueck_am);
  return (
    <>
      <Kopf
        titel={g.name}
        zurueck={{ href: "/admin/geraete", text: "Geräte" }}
        unter={
          <span className="flex flex-wrap items-center gap-x-2 gap-y-1">
            <span>
              <span className="zahlen font-semibold text-tinte">{g.inventarnummer}</span>
              {[akte.kategorie?.name, akte.standort?.name, bei ? `bei ${bei.profil_name}` : null]
                .filter(Boolean)
                .map((t) => ` · ${t}`)
                .join("")}
            </span>
            <StatusMarke status={akte.status} pruefgerecht={pruefgerecht(akte.aufgaben, heute)} />
            {g.ist_arbeitsplatz ? <Marke ton="hell">Arbeitsplatz</Marke> : null}
          </span>
        }
      >
        <DateiKnopf art="datei" href={`/admin/geraete/etiketten/pdf?ids=${g.id}`} className="knopf knopf-rahmen">
          QR-Etikett
        </DateiKnopf>
      </Kopf>
      {akte.eltern ? (
        <p className="-mt-4 mb-6 text-sm text-grau">
          Zubehör von{" "}
          <Link href={`/admin/geraete/${akte.eltern.id}`} className="underline">
            {akte.eltern.name} ({akte.eltern.inventarnummer})
          </Link>
        </p>
      ) : null}
      <div className="xl:grid xl:grid-cols-[13rem_minmax(0,1fr)] xl:gap-8">
        <Seitenleiste label="Bereiche" aktiv={bereich} eintraege={eintraege.map((x) => ({ ...x, href: link(x.schluessel) }))} />
        <div className="min-w-0">
          {bereich === "uebersicht" ? <Uebersicht akte={akte} /> : null}
          {bereich === "stammdaten" ? <Stammdaten akte={akte} /> : null}
          {bereich === "finanzen" ? <Finanzen akte={akte} /> : null}
          {bereich === "instandhaltung" ? <Instandhaltung akte={akte} /> : null}
          {bereich === "software" ? <Software akte={akte} /> : null}
          {bereich === "vertraege" ? <Vertraege akte={akte} /> : null}
          {bereich === "dokumente" ? <Dokumente akte={akte} /> : null}
          {bereich === "verlauf" ? <Verlauf akte={akte} /> : null}
        </div>
      </div>
    </>
  );
}
