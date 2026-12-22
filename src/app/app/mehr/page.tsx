import Link from "@/components/ort-link";
import { abmelden } from "@/app/login/actions";
import { Formular, Senden } from "@/components/admin/formular";
import { TaktStatus } from "@/components/admin/takt-status";
import { MailPushSchalter } from "@/components/mail/push-mail";
import { AppSuche } from "@/components/mobil/app-suche";
import { Klappe } from "@/components/mobil/klappe";
import { PushSchalter } from "@/components/mobil/push-schalter";
import { PushThemaSchalter } from "@/components/mobil/push-thema";
import { MobilKopf } from "@/components/mobil/teile";
import { DatenschutzTeam, WasIchDarf } from "@/components/mobil/ueber-mich";
import { pushTest, pushThemaSchalten } from "@/lib/aktionen/push";
import { benutzerMitRecht } from "@/lib/auth";
import { einstellungen } from "@/lib/einstellungen";
import { menueLaden } from "@/lib/menue";
import { PUSH_THEMEN, willPush } from "@/lib/push-themen";
import { rollenName } from "@/lib/rollen";
import { db } from "@/lib/supabase/admin";

export const metadata = { title: "Mehr" };

type Zeile = { href: string; text: string; anzahl?: number };

/**
 * Alle Bereiche der Verwaltung in denselben Gruppen wie am Rechner (`menueLaden`), jede Seite einzeln statt
 * aufklappbar: Am Handy ist Scrollen schneller als zweimal tippen. Darunter die eigene Arbeit und das eigene Gerät.
 */
export default async function MehrSeite() {
  const b = await benutzerMitRecht("termine");
  const { module } = await einstellungen();
  const [menue, { count: geraete }, { data: profil }] = await Promise.all([
    menueLaden(b),
    // Was der Server kennt, nicht was das Handy glaubt: Nur an diese Geräte gehen Nachrichten.
    db().from("push_abos").select("id", { count: "exact", head: true }).eq("profil_id", b.id),
    // „*“: push_aus gibt es erst mit der Migration push_themen
    db().from("profile").select("*").eq("id", b.id).maybeSingle(),
  ]);
  const mailPush = (profil?.mail_push as boolean | undefined) ?? true;
  // Ohne die Spalte ließe sich nichts speichern: dann keine Schalter, es geht wie bisher alles raus
  const themen = profil && "push_aus" in profil ? PUSH_THEMEN.filter((t) => b.rolle && t.rollen.includes(b.rolle) && (t.schluessel !== "geraete" || module.geraete)) : [];

  const gruppen = new Map<string, Zeile[]>();
  for (const e of menue) {
    // Die Übersicht ist hier „Heute“ und steht unten in der Leiste
    if (e.href === "/admin") continue;
    const zeilen = e.kinder ? e.kinder.map((k) => ({ href: k.href, text: k.lang ?? k.text, anzahl: k.anzahl })) : [{ href: e.href, text: e.text, anzahl: e.anzahl }];
    const gruppe = e.gruppe ?? "Verwaltung";
    gruppen.set(gruppe, [...(gruppen.get(gruppe) ?? []), ...zeilen]);
  }
  gruppen.set("Meine Arbeit", [
    { href: "/app/ich", text: module.zeiterfassung && b.zeiterfassung ? "Meine Aufträge und Stempeluhr" : "Meine Aufträge" },
    { href: "/app/ich/woche", text: "Meine Woche" },
    { href: "/app/ich/abwesenheit", text: "Urlaub und krank" },
    ...(module.zeiterfassung && b.zeiterfassung ? [{ href: "/app/ich/zeiten", text: "Meine Zeiten" }] : []),
    { href: "/app/ich/schulung", text: "Meine Schulung" },
  ]);

  return (
    <>
      <MobilKopf titel="Mehr" unter={`${b.name || b.email} · ${rollenName(b.rolle)}`} />
      <AppSuche>
        <nav aria-label="Alle Bereiche">
          {[...gruppen].map(([titel, zeilen]) => (
            <section key={titel}>
              <h2 className="bg-boden px-4 pb-2 pt-4 text-sm font-semibold text-grau">{titel}</h2>
              <ul className="divide-y divide-linie bg-weiss">
                {zeilen.map((z) => (
                  <li key={z.href}>
                    <Link href={z.href} className="flex min-h-12 items-center justify-between gap-3 px-4 py-2 font-semibold active:bg-papier">
                      <span className="min-w-0">{z.text}</span>
                      {z.anzahl ? <span className="zahlen min-w-6 shrink-0 rounded-full bg-rot px-1.5 text-center text-xs leading-5 text-weiss">{z.anzahl > 99 ? "99+" : z.anzahl}</span> : null}
                    </Link>
                  </li>
                ))}
              </ul>
            </section>
          ))}
        </nav>
        <h2 className="bg-boden px-4 pb-2 pt-4 text-sm font-semibold text-grau">Dieses Gerät und ich</h2>
        <div className="grid gap-px bg-linie">
          <Klappe id="benachrichtigungen" titel="Benachrichtigungen" stand={geraete ? (geraete === 1 ? "1 Gerät" : `${geraete} Geräte`) : "aus"}>
            <div className="grid gap-2">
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
            </div>
          </Klappe>
        </div>
        <div className="grid gap-6 p-4">
          <WasIchDarf profilId={b.id} />
          <DatenschutzTeam />
          <form action={abmelden}>
            <Senden art="rahmen" className="w-full">Abmelden</Senden>
          </form>
        </div>
      </AppSuche>
    </>
  );
}
