import { Abschnitt, Kopf } from "@/components/admin/ui";
import { ErFormular } from "@/components/geraete/er-formular";
import { benutzerMitRecht } from "@/lib/auth";
import { geraeteListe, partnerAuswahl } from "@/lib/geraete/daten";
import { mailLaden, zugang } from "@/lib/mail/postfach";

export const metadata = { title: "Eingangsrechnung erfassen" };

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export default async function Neu({ searchParams }: { searchParams: Promise<{ partner?: string; geraet?: string; mail?: string; anhang?: string }> }) {
  const b = await benutzerMitRecht("rechnungen");
  const sp = await searchParams;
  const [partner, { geraete }] = await Promise.all([partnerAuswahl(), geraeteListe()]);
  let mail: { id: string; anhang: number; name: string } | undefined;
  if (sp.mail && UUID.test(sp.mail) && /^\d+$/.test(sp.anhang ?? "")) {
    const m = await mailLaden(await zugang(b), sp.mail);
    const a = m?.anhaenge[Number(sp.anhang)];
    if (a) mail = { id: sp.mail, anhang: Number(sp.anhang), name: a.name };
  }
  return (
    <>
      <Kopf titel="Eingangsrechnung erfassen" zurueck={{ href: "/admin/eingangsrechnungen", text: "Eingangsrechnungen" }} />
      <Abschnitt>
        <ErFormular
          partner={partner.filter((p) => p.aktiv)}
          geraete={geraete.filter((g) => !g.abgang_am)}
          vorgabe={{ partnerId: sp.partner && UUID.test(sp.partner) ? sp.partner : undefined, geraetId: sp.geraet && UUID.test(sp.geraet) ? sp.geraet : undefined, mail }}
        />
      </Abschnitt>
    </>
  );
}
