import { aktuellerBenutzer } from "@/lib/auth";
import { LoginKarte } from "../karte";
import { SetzenFormular } from "../formulare";

export default async function Setzen({ searchParams }: { searchParams: Promise<{ weiter?: string }> }) {
  const [{ weiter = "" }, b] = await Promise.all([searchParams, aktuellerBenutzer()]);
  // Mit Startpasswort angemeldet: Der Inhaber kennt es, deshalb führt kein Weg an einem eigenen vorbei.
  const pflicht = Boolean(b?.passwortWechseln);
  return (
    <LoginKarte titel={pflicht ? "Eigenes Passwort festlegen" : "Passwort festlegen"}>
      {pflicht ? (
        <p className="mb-4 text-sm text-grau">Willkommen{b?.name ? `, ${b.name.split(" ")[0]}` : ""}. Das Startpasswort gilt nur für die erste Anmeldung. Bitte legen Sie jetzt ein eigenes fest.</p>
      ) : null}
      <SetzenFormular weiter={weiter} abmelden={pflicht} />
    </LoginKarte>
  );
}
