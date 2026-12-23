import { Kasten, Kopf, Leer } from "@/components/admin/ui";
import { EtikettenAuswahl } from "@/components/geraete/etiketten-auswahl";
import { benutzerMitRecht } from "@/lib/auth";
import { einrichtung, geraeteListe } from "@/lib/geraete/daten";

export const metadata = { title: "QR-Etiketten" };

export default async function Etiketten() {
  await benutzerMitRecht("geraete");
  const [{ geraete }, { kategorien }] = await Promise.all([geraeteListe(), einrichtung()]);
  const liste = geraete.filter((g) => !g.abgang_am).map((g) => ({ id: g.id, name: g.name, inventarnummer: g.inventarnummer, kategorie: kategorien.find((k) => k.id === g.kategorie_id)?.name ?? "Ohne Kategorie", qr_etikett: g.qr_etikett }));
  return (
    <>
      <Kopf titel="QR-Etiketten" zurueck={{ href: "/admin/geraete", text: "Geräte" }} />
      {liste.length ? <EtikettenAuswahl geraete={liste} /> : <Kasten><Leer>Noch keine Geräte.</Leer></Kasten>}
    </>
  );
}
