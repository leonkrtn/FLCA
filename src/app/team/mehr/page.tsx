import { Klappe } from "@/components/mobil/klappe";
import { abmelden } from "@/app/login/actions";
import { Gruppe, Inhalt, MobilKopf, Zeile } from "@/components/mobil/teile";
import { PushSchalter } from "@/components/mobil/push-schalter";
import { DatenschutzTeam, WasIchDarf } from "@/components/mobil/ueber-mich";
import { MailPushSchalter } from "@/components/mail/push-mail";
import { Formular, Senden } from "@/components/admin/formular";
import { pushTest } from "@/lib/aktionen/push";
import { benutzerMitRecht } from "@/lib/auth";
import { rollenName } from "@/lib/rollen";
import { einstellungen } from "@/lib/einstellungen";
import { db } from "@/lib/supabase/admin";

export const metadata = { title: "Mehr" };

export default async function TeamMehr() {
  const b = await benutzerMitRecht("werkstatt");
  const { module } = await einstellungen();
  const { data: p } = await db().from("profile").select("mail_push").eq("id", b.id).maybeSingle();
  const mailPush = (p?.mail_push as boolean | undefined) ?? true;
  return (
    <>
      <MobilKopf titel="Mehr" />
      <Inhalt>
        <ul className="liste">
          {module.geraete ? <Zeile href="/team/geraete" titel="Geräte" unter="Scannen, Störung melden, Pflege, Anleitungen" pfeil /> : null}
          <Zeile href="/team/schulung" titel="Schulung" unter="Anleitungen und Videos" pfeil />
          <Zeile href="/team/notizen" titel="Meine Erinnerungen" unter="Notizen, an die du erinnert wirst" pfeil />
          {b.rolle !== "mitarbeiter" ? <Zeile href="/app" titel="Werkstatt-App" unter="Termine, Kunden, Rechnungen" pfeil /> : null}
        </ul>
        <Gruppe titel="Dieses Gerät und ich" rechts={`${b.name || b.email}, ${rollenName(b.rolle)}`}>
          <div className="grid gap-2">
            <Klappe id="benachrichtigungen" titel="Benachrichtigungen">
              <div className="grid gap-3">
                <p className="text-sm text-grau">Push, wenn dein Urlaub genehmigt ist, sich etwas an deinen Aufträgen ändert oder eine Erinnerung fällig ist.</p>
                <PushSchalter />
                <MailPushSchalter an={mailPush} />
                <Formular aktion={pushTest} className="grid">
                  <Senden art="rahmen" vorab="Gesendet">Test-Push an mich</Senden>
                </Formular>
              </div>
            </Klappe>
            <WasIchDarf profilId={b.id} />
            <DatenschutzTeam />
          </div>
        </Gruppe>
        <form action={abmelden} className="grid">
          <Senden art="rahmen">Abmelden</Senden>
        </form>
      </Inhalt>
    </>
  );
}
