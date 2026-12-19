import { FormulareAmAuftrag } from "@/components/mobil/formulare";
import { einstellungen } from "@/lib/einstellungen";
import { weich } from "@/lib/fehler";
import { formulareLaden } from "@/lib/werkstatt";

/** Formulare am Auftrag mit Daten (Verwaltung, Werkstatt-App, Team-App). */
export async function FormulareBereich({ terminId }: { terminId: string }) {
  const [e, formulare] = await Promise.all([einstellungen(), weich(() => formulareLaden(terminId), [], "Formulare am Auftrag")]);
  return <FormulareAmAuftrag terminId={terminId} formulare={formulare} arten={e.formulare.arten} />;
}
