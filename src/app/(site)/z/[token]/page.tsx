import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { Bezahlen } from "@/components/site/bezahlen";
import { einstellungen } from "@/lib/einstellungen";
import { datumLangText, euro, zeit } from "@/lib/format";
import { terminLaden } from "@/lib/termine";
import { zahlungPerToken } from "@/lib/zahlung/daten";
import { jetztMs } from "@/lib/zeit";
import { WIDERRUFSFRIST_TAGE, ZAHLUNG_TEXT } from "@/lib/zahlung/regeln";

export const dynamic = "force-dynamic";
export const metadata: Metadata = { title: "Anzahlung", robots: { index: false, follow: false } };

/** Zahlungslink aus der Terminbestätigung. Für Kunden nur Abgabezeit, keine Dauer. */
export default async function Zahlungsseite({ params, searchParams }: { params: Promise<{ token: string }>; searchParams: Promise<{ fertig?: string }> }) {
  const [{ token }, { fertig }] = await Promise.all([params, searchParams]);
  const z = await zahlungPerToken(token);
  if (!z) notFound();
  const [t, e] = await Promise.all([z.termin_id ? terminLaden(z.termin_id) : null, einstellungen()]);
  const abgelaufen = z.status === "offen" && z.faellig_bis !== null && new Date(z.faellig_bis).getTime() < jetztMs();

  return (
    <div className="rand pb-24 *:max-w-2xl pt-8 md:pt-14">
      <p className="mb-2 text-sm font-medium uppercase tracking-[0.14em] text-grau">Anzahlung</p>
      <h1 className="schmal mb-6 text-4xl md:text-5xl">{t?.leistung_name ?? "Ihr Termin"}</h1>
      <dl className="mb-8 grid gap-y-3 rounded-lg bg-flaeche p-5 sm:grid-cols-[10rem_minmax(0,1fr)]">
        <dt className="text-grau">Abgabe</dt>
        <dd className="font-semibold">{t?.beginn ? `${datumLangText(t.beginn)}, ${zeit(t.beginn)} Uhr` : "–"}</dd>
        <dt className="text-grau">Anzahlung</dt>
        <dd className="zahlen font-semibold">{euro(z.anzahlung_cent)}</dd>
        {z.status === "offen" && z.faellig_bis ? (
          <>
            <dt className="text-grau">Bitte bis</dt>
            <dd>
              {datumLangText(z.faellig_bis)}, {zeit(z.faellig_bis)} Uhr
            </dd>
          </>
        ) : null}
        <dt className="text-grau">Stand</dt>
        <dd>{fertig && z.status === "offen" ? "Zahlung wird bestätigt …" : ZAHLUNG_TEXT[z.status]}</dd>
      </dl>

      {z.status === "offen" && !abgelaufen && !fertig && t?.status === "bestaetigt" ? (
        <>
          {/* Mit der Zahlung kommt online ein Vertrag zustande: Widerrufsrecht vorher nennen, Absage in der Frist ist ein Widerruf (AGB § 10 Abs. 3) */}
          <p className="mb-4">
            Die Anzahlung wird mit der Rechnung verrechnet. Sagen Sie bis {e.anzahlung.erstattungFristStd} Stunden vor der Abgabe ab, bekommen Sie sie vollständig zurück,
            ebenso bei jeder Absage oder jedem Widerruf innerhalb von {WIDERRUFSFRIST_TAGE} Tagen nach der Zahlung. Sagen Sie danach kurzfristig ab oder kommen Sie nicht, behalten
            wir die Anzahlung als Ausfallgebühr ein; Sie können nachweisen, dass uns kein oder ein geringerer Schaden entstanden ist. Mehr als die Anzahlung behalten wir nie ein.
          </p>
          <p className="mb-6 text-sm text-grau">
            Als Verbraucher haben Sie ein Widerrufsrecht. Einzelheiten stehen in der{" "}
            <Link href="/widerruf" className="underline" target="_blank">
              Widerrufsbelehrung
            </Link>
            ; widerrufen können Sie auch über{" "}
            <Link href={`/vertrag-widerrufen?termin=${t.token}`} className="underline">
              Vertrag widerrufen
            </Link>
            .
          </p>
          {e.buchung.mehrkostenHinweis ? <p className="mb-6 text-sm text-grau">{e.buchung.mehrkostenHinweis}</p> : null}
          <Bezahlen token={token} anzahlungCent={z.anzahlung_cent} vollCent={z.voll_cent} />
        </>
      ) : null}
      {fertig ? <p className="text-lg">Danke! Sobald die Zahlung bei uns angekommen ist, steht sie hier als bezahlt. Das dauert meist nur Sekunden.</p> : null}
      {abgelaufen ? <p className="text-lg">Die Frist ist abgelaufen. Bitte rufen Sie uns an: {e.firma.telefon}</p> : null}
      {t ? (
        <Link href={`/t/${t.token}`} className="knopf knopf-rahmen mt-8">
          Zum Termin
        </Link>
      ) : null}
    </div>
  );
}
