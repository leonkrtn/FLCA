import { zusatzSeite } from "@/components/admin/zusatz-editor";
import { MobilKopf } from "@/components/mobil/teile";

export const metadata = { title: "Zusatzarbeit" };

export default async function AppZusatzBearbeiten({ params }: { params: Promise<{ id: string; zusatz: string }> }) {
  const { id, zusatz } = await params;
  const { t, unter, editor } = await zusatzSeite(id, zusatz, "app");
  return (
    <>
      <MobilKopf titel="Zusatzarbeit" unter={unter} zurueck={`/app/termine/${t.id}#zusatz`} />
      <div className="bg-weiss p-4">{editor}</div>
    </>
  );
}
