import type { Metadata } from "next";
import { DateiKnopf } from "@/components/mobil/datei-knopf";
import { datum, euro } from "@/lib/format";
import { kontoRechnungen } from "@/lib/konto/daten";
import { kontoPflicht } from "@/lib/konto/sitzung";

export const metadata: Metadata = { title: "Rechnungen" };

export default async function KontoRechnungen() {
  const k = await kontoPflicht();
  const rechnungen = await kontoRechnungen(k.kunde.id);
  if (!rechnungen.length) return <p className="text-grau">Noch keine Rechnungen.</p>;
  return (
    <ul className="grid gap-2">
      {rechnungen.map((r) => (
        <li key={r.id} className="flex flex-wrap items-center justify-between gap-x-6 gap-y-2 rounded-lg bg-flaeche px-5 py-4">
          <div>
            <p className="font-semibold">{r.nummer}</p>
            <p className="text-sm text-grau">
              {r.rechnungsdatum ? datum(r.rechnungsdatum) : ""}
              {r.storno_zu ? " · Stornorechnung" : r.status === "storniert" ? " · storniert" : r.status === "bezahlt" ? " · bezahlt" : r.offen > 0 ? ` · offen ${euro(r.offen)}` : ""}
            </p>
          </div>
          <div className="flex items-center gap-5">
            <span className="zahlen font-semibold">{euro(Number(r.summe_brutto_cent))}</span>
            <DateiKnopf art="datei" href={`/r/${r.token}`} className="knopf knopf-rahmen">
              PDF
            </DateiKnopf>
          </div>
        </li>
      ))}
    </ul>
  );
}
