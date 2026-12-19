import type { Metadata } from "next";
import { einstellungen } from "@/lib/einstellungen";
import { teilnahmeStandard } from "@/lib/rechtstexte-standard";

export const revalidate = 3600;
export const metadata: Metadata = { title: "Teilnahmebedingungen Treueprogramm" };

export default async function Teilnahmebedingungen() {
  const e = await einstellungen();
  return (
    <article className="rand pb-24 *:max-w-3xl pt-8 md:pt-14">
      <h1 className="schmal mb-8 text-4xl md:text-5xl">Teilnahmebedingungen Treueprogramm</h1>
      <div className="rechtstext" dangerouslySetInnerHTML={{ __html: teilnahmeStandard(e.firma, e.treue, e.anzahlung.aktiv) }} />
    </article>
  );
}
