import type { Metadata } from "next";
import { DateiKnopf } from "@/components/mobil/datei-knopf";
import { Leer, Marke } from "@/components/site/konto-ui";
import { datum, euro } from "@/lib/format";
import { kontoRechnungen } from "@/lib/konto/daten";
import { kontoPflicht } from "@/lib/konto/sitzung";

export const metadata: Metadata = { title: "Rechnungen" };

export default async function KontoRechnungen() {
  const k = await kontoPflicht();
  const rechnungen = await kontoRechnungen(k.kunde.id);
  if (!rechnungen.length) return <Leer>Noch keine Rechnungen.</Leer>;
  return (
    <ul className="grid gap-2">
      {rechnungen.map((r) => (
        <li key={r.id} className="flex flex-wrap items-center justify-between gap-x-6 gap-y-2 rounded-lg bg-flaeche px-5 py-4">
          <div className="min-w-0">
            <p className="flex flex-wrap items-center gap-2 font-semibold">
              {r.nummer}
              {r.storno_zu ? <Marke>Storno</Marke> : r.status === "storniert" ? <Marke>storniert</Marke> : r.status === "bezahlt" ? <Marke>bezahlt</Marke> : r.offen > 0 ? <Marke hell>offen {euro(r.offen)}</Marke> : null}
            </p>
            <p className="text-sm text-grau">{r.rechnungsdatum ? datum(r.rechnungsdatum) : ""}</p>
          </div>
          <div className="flex items-center gap-4">
            <span className="zahlen schmal text-2xl">{euro(Number(r.summe_brutto_cent))}</span>
            <DateiKnopf art="datei" href={`/r/${r.token}`} className="knopf knopf-dunkel knopf-klein">
              PDF
            </DateiKnopf>
          </div>
        </li>
      ))}
    </ul>
  );
}
