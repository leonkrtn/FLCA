import Link from "@/components/ort-link";
import { abmelden } from "@/app/login/actions";
import { MobilKopf } from "@/components/mobil/teile";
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
      <MobilKopf titel="Mehr" unter={`${b.name || b.email} · ${rollenName(b.rolle)}`} />
      <div className="grid gap-6 p-4">
        {module.geraete ? (
          <section className="grid gap-2">
            <h2 className="font-semibold">Geräte</h2>
            <p className="text-sm text-grau">QR-Code am Gerät scannen, Störung melden, Pflege abhaken, Anleitungen lesen.</p>
            <Link href="/team/geraete" className="knopf knopf-dunkel w-full">Zu den Geräten</Link>
          </section>
        ) : null}
        <section className="grid gap-2">
          <h2 className="font-semibold">Schulung</h2>
          <p className="text-sm text-grau">Anleitungen und Videos: wie die App funktioniert und wie bestimmte Arbeiten gemacht werden.</p>
          <Link href="/team/schulung" className="knopf knopf-dunkel w-full">Zur Schulung</Link>
        </section>
        <section className="grid gap-2">
          <h2 className="font-semibold">Benachrichtigungen</h2>
          <p className="text-sm text-grau">Push, wenn dein Urlaub genehmigt ist, sich etwas an deinen Aufträgen ändert oder eine Erinnerung fällig ist.</p>
          <PushSchalter />
          <MailPushSchalter an={mailPush} />
          <Formular aktion={pushTest}>
            <Senden art="rahmen" className="w-full" vorab="Gesendet">Test-Push an mich</Senden>
          </Formular>
        </section>
        <WasIchDarf profilId={b.id} />
        <DatenschutzTeam />
        <Link href="/team/notizen" className="knopf knopf-rahmen w-full">Meine Erinnerungen</Link>
        {b.rolle !== "mitarbeiter" ? (
          <Link href="/app" className="knopf knopf-rahmen w-full">Zur Werkstatt-App</Link>
        ) : null}
        <form action={abmelden}>
          <Senden art="rahmen" className="w-full">Abmelden</Senden>
        </form>
      </div>
    </>
  );
}
