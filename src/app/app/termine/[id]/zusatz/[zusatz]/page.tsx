import { zusatzSeite } from "@/components/admin/zusatz-editor";
import { MobilKopf } from "@/components/mobil/teile";

export const metadata = { title: "Zusatzarbeit" };

export default async function AppZusatzBearbeiten({ params }: { params: Promise<{ id: string; zusatz: string }> }) {
  const { id, zusatz } = await params;
  const { t, editor } = await zusatzSeite(id, zusatz, "app");
  return (
    <>
      <MobilKopf titel="Zusatzarbeit" zurueck={`/app/termine/${t.id}#zusatz`} />
      <div className="px-4 pb-2 pt-4 md:px-8">{editor}</div>
    </>
  );
}
