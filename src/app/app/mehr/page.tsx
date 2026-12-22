import Link from "next/link";
import { abmelden } from "@/app/login/actions";
import { MobilKopf } from "@/components/mobil/teile";
import { PushSchalter } from "@/components/mobil/push-schalter";
import { PushThemaSchalter } from "@/components/mobil/push-thema";
import { MailPushSchalter } from "@/components/mail/push-mail";
import { Formular, Senden } from "@/components/admin/formular";
import { TaktStatus } from "@/components/admin/takt-status";
import { pushTest, pushThemaSchalten } from "@/lib/aktionen/push";
import { benutzerMitRecht } from "@/lib/auth";
import { PUSH_THEMEN, willPush } from "@/lib/push-themen";
import { darf, rollenName } from "@/lib/rollen";
import { einstellungen } from "@/lib/einstellungen";
import { db } from "@/lib/supabase/admin";
import { ungelesen, zugang } from "@/lib/mail/postfach";

export const metadata = { title: "Mehr" };

export default async function MehrSeite() {
  const b = await benutzerMitRecht("termine");
  const { module } = await einstellungen();
  // Was der Server kennt, nicht was das Handy glaubt: Nur an diese Geräte gehen Nachrichten.
  const [{ count: geraete }, post, { data: profil }] = await Promise.all([
    db().from("push_abos").select("id", { count: "exact", head: true }).eq("profil_id", b.id),
    zugang(b).then(ungelesen),
    // „*“: push_aus gibt es erst mit der Migration push_themen
    db().from("profile").select("*").eq("id", b.id).maybeSingle(),
  ]);
  const mailPush = (profil?.mail_push as boolean | undefined) ?? true;
  // Ohne die Spalte ließe sich nichts speichern: dann keine Schalter, es geht wie bisher alles raus
  const themen = profil && "push_aus" in profil ? PUSH_THEMEN.filter((t) => b.rolle && t.rollen.includes(b.rolle) && (t.schluessel !== "geraete" || module.geraete)) : [];
  const neueMails = post.gesamt;
  return (
    <>
      <MobilKopf titel="Mehr" unter={`${b.name || b.email} · ${rollenName(b.rolle)}`} />
      <div className="grid gap-6 p-4">
        <section className="grid gap-2">
          <h2 className="font-semibold">Benachrichtigungen</h2>
          <p className="text-sm text-grau">
            {geraete ? `Push ist eingeschaltet auf ${geraete === 1 ? "einem Gerät" : `${geraete} Geräten`}.` : "Push ist noch auf keinem Gerät eingeschaltet."}
          </p>
          <PushSchalter />
          {themen.length ? (
            <div className="grid divide-y divide-linie border-y border-linie [&>*]:py-2">
              {themen.map((t) => (
                <PushThemaSchalter key={t.schluessel} titel={t.titel} text={t.text} an={willPush(profil?.push_aus, t.schluessel)} aktion={pushThemaSchalten.bind(null, t.schluessel)} />
              ))}
              <MailPushSchalter an={mailPush} />
            </div>
          ) : (
            <MailPushSchalter an={mailPush} />
          )}
          <p className="text-sm text-grau">Widerrufe, Fehler im System und eigene Erinnerungen kommen immer.</p>
          <Formular aktion={pushTest}>
            <Senden art="rahmen" className="w-full" vorab="Gesendet">Test-Push an mich</Senden>
          </Formular>
          <TaktStatus />
        </section>
        <nav className="grid grid-cols-1 gap-px bg-linie">
          <Link href="/app/mail" className="flex items-center justify-between bg-weiss px-4 py-4 font-semibold">
            Mail
            {neueMails ? <span className="zahlen min-w-6 rounded-full bg-rot px-1.5 text-center text-xs leading-5 text-weiss">{neueMails}</span> : null}
          </Link>
          {module.geraete && darf(b.rolle, "geraete") ? (
            <Link href="/app/geraete" className="flex items-center justify-between bg-weiss px-4 py-4 font-semibold">
              Geräte
              <span className="text-sm font-normal text-grau">QR scannen, Prüfung, Störung</span>
            </Link>
          ) : null}
          <Link href="/app/ablaufplaene" className="flex items-center justify-between bg-weiss px-4 py-4 font-semibold">
            Ablaufpläne
            <span className="text-sm font-normal text-grau">Blätter einscannen</span>
          </Link>
          {[
            ["/app/notizen", "Notizen und Erinnerungen"],
            ["/app/anfragen", "Alle Anfragen"],
            ["/admin/kalender", "Wochenkalender"],
            ["/app/suche", "Suche: Kunden, Termine, Belege"],
            ["/team", "Team-Ansicht"],
            ["/admin", "Volle Verwaltung (für den Rechner)"],
          ].map(([h, t]) => (
            <Link key={h} href={h} className="bg-weiss px-4 py-4 font-semibold">{t}</Link>
          ))}
        </nav>
        <form action={abmelden}>
          <Senden art="rahmen" className="w-full">Abmelden</Senden>
        </form>
      </div>
    </>
  );
}
