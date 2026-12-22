import { Abschnitt, Kopf } from "@/components/admin/ui";
import { zusatzSeite } from "@/components/admin/zusatz-editor";

export const metadata = { title: "Zusatzarbeit" };

export default async function ZusatzBearbeiten({ params }: { params: Promise<{ id: string; zusatz: string }> }) {
  const { id, zusatz } = await params;
  const { t, unter, editor } = await zusatzSeite(id, zusatz, "admin");
  return (
    <>
      <Kopf titel="Zusatzarbeit" unter={unter} zurueck={{ href: `/admin/termine/${t.id}#zusatz`, text: "Termin" }} />
      <Abschnitt className="min-w-0">{editor}</Abschnitt>
    </>
  );
}
