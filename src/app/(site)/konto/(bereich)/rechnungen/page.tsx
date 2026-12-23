import type { Metadata } from "next";
import { Marke } from "@/components/admin/ui";
import { Betrag, Gruppe } from "@/components/mobil/teile";
import { DateiZeile, KontoLeer } from "@/components/site/konto-ui";
import { datum } from "@/lib/format";
import { kontoRechnungen } from "@/lib/konto/daten";
import { kontoPflicht } from "@/lib/konto/sitzung";

export const metadata: Metadata = { title: "Rechnungen" };

export default async function KontoRechnungen() {
  const k = await kontoPflicht();
  const rechnungen = await kontoRechnungen(k.kunde.id);
  if (!rechnungen.length) return <KontoLeer>Noch keine Rechnungen.</KontoLeer>;
  const zeile = (r: (typeof rechnungen)[number]) => (
    <DateiZeile
      key={r.id}
      href={`/r/${r.token}`}
      titel={r.nummer}
      unter={r.rechnungsdatum ? datum(r.rechnungsdatum) : ""}
      rechts={
        <Betrag betrag={r.offen > 0 ? r.offen : Number(r.summe_brutto_cent)}>
          {r.storno_zu ? <Marke ton="hell">Storno</Marke> : r.status === "storniert" ? <Marke ton="hell">storniert</Marke> : r.offen > 0 ? <Marke ton="warnung">offen</Marke> : r.status === "bezahlt" ? <Marke ton="ok">bezahlt</Marke> : null}
        </Betrag>
      }
    />
  );
  const offen = rechnungen.filter((r) => r.offen > 0);
  const rest = rechnungen.filter((r) => !(r.offen > 0));
  return (
    <div className="grid gap-6">
      {offen.length ? (
        <Gruppe titel="Offen" anzahl={offen.length}>
          <ul className="liste">{offen.map(zeile)}</ul>
        </Gruppe>
      ) : null}
      {rest.length ? (
        <Gruppe titel={offen.length ? "Erledigt" : "Alle Rechnungen"}>
          <ul className="liste">{rest.map(zeile)}</ul>
        </Gruppe>
      ) : null}
    </div>
  );
}
