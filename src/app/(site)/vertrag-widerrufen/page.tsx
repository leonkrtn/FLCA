import type { Metadata } from "next";
import Link from "next/link";
import { WiderrufFormular } from "@/components/site/widerruf-formular";
import { widerrufVorlage } from "@/lib/widerruf";

export const dynamic = "force-dynamic";
export const metadata: Metadata = { title: "Vertrag widerrufen", robots: { index: false, follow: true } };

/**
 * Widerrufsfunktion nach § 356a BGB: im Fuß jeder Seite als „Vertrag widerrufen“, mit `?termin=` bzw. `?kv=`
 * vom Termin, Kostenvoranschlag oder der Zahlung aus vorausgefüllt. Was danach passiert: src/lib/widerruf.ts.
 */
export default async function VertragWiderrufen({ searchParams }: { searchParams: Promise<{ termin?: string; kv?: string }> }) {
  const { termin, kv } = await searchParams;
  const vorlage = await widerrufVorlage(termin ?? "", kv ?? "");
  return (
    <article className="rand pb-24 *:max-w-2xl pt-8 md:pt-14">
      <h1 className="schmal mb-6 text-4xl md:text-5xl">Vertrag widerrufen</h1>
      <p className="mb-3">
        Haben Sie online, per E-Mail oder Telefon einen Vertrag mit uns geschlossen, können Sie ihn als Verbraucher innerhalb von 14 Tagen ohne Angabe von Gründen widerrufen. Nennen
        Sie uns dafür Ihren Namen, den Vertrag und Ihre E-Mail-Adresse. Sobald Sie auf „Widerruf bestätigen“ tippen, ist der Widerruf abgegeben, und Sie bekommen sofort eine
        Eingangsbestätigung per E-Mail.
      </p>
      <p className="mb-8 text-sm text-grau">
        Was danach gilt, steht in der{" "}
        <Link href="/widerruf" className="underline">
          Widerrufsbelehrung
        </Link>
        . Einen Termin nur absagen oder verschieben können Sie auch über den Link in Ihrer Terminbestätigung.
      </p>
      <WiderrufFormular vorlage={vorlage} />
    </article>
  );
}
