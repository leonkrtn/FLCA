import "server-only";
import { einstellungen } from "../einstellungen";
import { einstellungenSuchen, einstellungenVerzeichnis, trefferLink, verweiseFuer } from "../einstellungen-suche";
import { weich } from "../fehler";
import { datumKurzText, euro } from "../format";
import { kvStatusText, type Kostenvoranschlag } from "../rechnung/kostenvoranschlaege";
import { RECHNUNG_STATUS, type Rechnung } from "../rechnung/rechnungen";
import { darf, type Rolle } from "../rollen";
import { db } from "../supabase/admin";
import { STATUS_TEXT, TERMIN_FELDER, type Termin } from "../termine";
import { WHATSAPP_STANDARD, WHATSAPP_VORLAGEN } from "../whatsapp";
import { MINDESTLAENGE, type SuchGruppe, type SuchOrt } from "./regeln";

/** So viele Treffer je Gruppe: genug zum Wiedererkennen, wer mehr braucht, tippt weiter oder öffnet die Liste. */
const JE_GRUPPE = 5;

/**
 * Suche im Kopf der Verwaltung. Gesucht wird in der Datenbank über alle Einträge (Funktionen `…_suchen`), nie auf
 * einer schon gekürzten Liste (Fehlerbuch „findet Älteres nicht“). Jede Gruppe nur mit dem passenden Recht; fällt
 * eine aus, fehlt nur sie. `ort` „app“: dieselbe Suche für die Werkstatt-App, mit Links auf deren Seiten und ohne
 * Einstellungen und „alle anzeigen“ (die langen Listen gibt es nur in der Verwaltung).
 */
export async function ueberallSuchen(rolle: Rolle | null, q: string, ort: SuchOrt = "admin"): Promise<SuchGruppe[]> {
  const app = ort === "app";
  const suche = q.trim().slice(0, 80);
  if (suche.length < MINDESTLAENGE) return [];
  const gruppe = async (titel: string, erlaubt: boolean, laden: () => Promise<SuchGruppe["treffer"]>, alle?: string): Promise<SuchGruppe | null> => {
    if (!erlaubt) return null;
    const treffer = await weich(laden(), [], `Suche: ${titel}`);
    return treffer.length ? { titel, treffer, alle: !app && treffer.length >= JE_GRUPPE ? alle : undefined } : null;
  };
  const an = encodeURIComponent(suche);
  const zeile = (...teile: (string | null | undefined)[]) => teile.filter((x) => x?.trim()).join(" · ");

  // Wonach eine Suchfunktion sortiert oder gefiltert wird, muss auch in select stehen, sonst findet PostgREST die Spalte nicht
  const gruppen = await Promise.all([
    gruppe(
      "Kunden",
      darf(rolle, "kunden"),
      async () => {
        const { data } = await db().rpc("kunden_suchen", { suche }).select("id, nummer, name, firma, ort, aktualisiert_am").order("aktualisiert_am", { ascending: false }).limit(JE_GRUPPE);
        type K = { id: string; nummer: number; name: string; firma: string; ort: string };
        return ((data ?? []) as unknown as K[]).map((k) => ({ href: `/${ort}/kunden/${k.id}`, titel: k.firma ? zeile(k.name, k.firma) : k.name, zusatz: zeile(`Nr. ${k.nummer}`, k.ort) }));
      },
      `/admin/kunden?q=${an}`,
    ),
    gruppe("Fahrzeuge", darf(rolle, "kunden"), async () => {
      const { data } = await db().rpc("fahrzeuge_suchen", { suche }).select("id, kennzeichen, marke_modell, aktualisiert_am, kunde:kunden(id, name)").order("aktualisiert_am", { ascending: false }).limit(JE_GRUPPE);
      type F = { id: string; kennzeichen: string; marke_modell: string; kunde: { id: string; name: string } | null };
      // Eine Fahrzeugakte gibt es in der App nicht, dort führt das Kennzeichen zum Kunden
      return ((data ?? []) as unknown as F[]).filter((f) => !app || f.kunde).map((f) => ({ href: app ? `/app/kunden/${f.kunde!.id}` : `/admin/fahrzeuge/${f.id}`, titel: f.kennzeichen, zusatz: zeile(f.marke_modell, f.kunde?.name) }));
    }),
    gruppe(
      "Termine und Aufträge",
      darf(rolle, "termine"),
      async () => {
        const { data } = await db().rpc("termine_suchen", { suche }).select(TERMIN_FELDER).order("beginn", { ascending: false, nullsFirst: true }).limit(JE_GRUPPE);
        return ((data ?? []) as unknown as Termin[]).map((t) => ({
          href: `/${ort}/termine/${t.id}`,
          titel: zeile(t.auftrag_nummer, t.leistung_name),
          zusatz: zeile(t.beginn ? datumKurzText(t.beginn) : "ohne Termin", t.kunde?.name, t.fahrzeug?.kennzeichen, STATUS_TEXT[t.status]),
        }));
      },
      `/admin/termine?ansicht=alle&q=${an}`,
    ),
    gruppe(
      "Rechnungen",
      darf(rolle, "rechnungen"),
      async () => {
        const { data } = await db().rpc("rechnungen_suchen", { suche }).select("*").order("erstellt_am", { ascending: false }).limit(JE_GRUPPE);
        return ((data ?? []) as unknown as Rechnung[]).map((r) => ({
          href: `/${ort}/rechnungen/${r.id}`,
          titel: zeile(r.nummer ?? "Entwurf", r.empfaenger?.firma || r.empfaenger?.name),
          zusatz: zeile(euro(Number(r.summe_brutto_cent)), r.storno_zu ? "Storno" : RECHNUNG_STATUS[r.status], r.fahrzeug?.kennzeichen),
        }));
      },
      `/admin/rechnungen?q=${an}`,
    ),
    gruppe(
      "Kostenvoranschläge",
      darf(rolle, "rechnungen"),
      async () => {
        const { data } = await db().rpc("kostenvoranschlaege_suchen", { suche }).select("*").is("archiviert_am", null).order("erstellt_am", { ascending: false }).limit(JE_GRUPPE);
        return ((data ?? []) as unknown as Kostenvoranschlag[]).map((k) => ({
          href: `/${ort}/kostenvoranschlaege/${k.id}`,
          titel: zeile(k.nummer ?? "Entwurf", k.empfaenger?.firma || k.empfaenger?.name),
          zusatz: zeile(euro(k.summe_brutto_cent), kvStatusText(k), k.fahrzeug?.kennzeichen),
        }));
      },
      `/admin/kostenvoranschlaege?q=${an}`,
    ),
    // Dasselbe Verzeichnis wie die Suche in den Einstellungen. Die Menüpunkte sucht der Browser selbst.
    gruppe("Einstellungen", !app, async () => {
      const e = darf(rolle, "einstellungen") ? await einstellungen() : null;
      const verzeichnis = [
        ...(e ? einstellungenVerzeichnis({ e, whatsapp: WHATSAPP_VORLAGEN.map((v) => ({ ...v, text: e.whatsapp[v.schluessel] || WHATSAPP_STANDARD[v.schluessel] })) }) : []),
        ...verweiseFuer((r) => darf(rolle, r)),
      ];
      return einstellungenSuchen(suche, verzeichnis, 4).map(({ eintrag: x }) => ({ href: trefferLink(x), titel: x.titel, zusatz: x.href ? x.bereichTitel : zeile("Einstellungen", x.bereichTitel) }));
    }),
  ]);
  return gruppen.filter((g) => g !== null);
}
