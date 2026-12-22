import "server-only";
import { createHash, createHmac, timingSafeEqual } from "node:crypto";
import { ENV, KONFIGURIERT } from "../env";
import { testmodus } from "./testmodus";

/**
 * Zahlungsanbieter hinter einer Schnittstelle (wie Mail und Push). Feature-Code ruft nur `zahlungsdienst()`
 * auf, nie Stripe direkt. Stripe über seine REST-Schnittstelle per fetch, ohne SDK: Wir brauchen nur die
 * Bezahlseite (Checkout), die Erstattung und die Prüfung des Webhooks.
 *
 * Ohne Schlüssel (`KONFIGURIERT.zahlung`) ist nichts davon aktiv: Es wird keine Anzahlung verlangt. Im
 * Testmodus (Systemcheck) geht nichts an Stripe, der Versuch wird nur aufgeschrieben.
 */

export type Bezahlseite = { id: string; url: string };

export type Zahlungsdienst = {
  /** Bezahlseite für einen Betrag; `ref` kommt im Webhook als client_reference_id zurück. */
  bezahlseite(a: { betragCent: number; titel: string; email: string; ref: string; zurueck: string; abbruch: string; ablaufMin: number }): Promise<Bezahlseite>;
  /** Erstattet eine Zahlung (ganz oder teilweise); gibt die Kennung der Erstattung zurück. */
  erstatten(zahlungRef: string, betragCent: number, schluessel?: string): Promise<string>;
};

const API = "https://api.stripe.com/v1";

async function stripe<T>(pfad: string, felder: Record<string, string | number>, schluessel?: string): Promise<T> {
  const res = await fetch(`${API}${pfad}`, {
    method: "POST",
    headers: { ...(schluessel ? { "Idempotency-Key": schluessel } : {}), authorization: `Bearer ${ENV.stripeSecretKey}`, "content-type": "application/x-www-form-urlencoded" },
    body: new URLSearchParams(Object.entries(felder).map(([k, v]) => [k, String(v)])),
    cache: "no-store",
  });
  const json = (await res.json().catch(() => ({}))) as T & { error?: { message?: string } };
  if (!res.ok) throw new Error(`Stripe ${pfad}: ${json.error?.message ?? res.status}`);
  return json;
}

const stripeDienst: Zahlungsdienst = {
  async bezahlseite(a) {
    const versuche = testmodus();
    if (versuche) {
      versuche.push({ kanal: "zahlung", an: [a.email], text: `${a.titel}: ${a.betragCent} Cent`, fehler: a.betragCent > 0 ? [] : ["Betrag 0"] });
      return { id: "test", url: a.zurueck };
    }
    // Stripe nimmt 30 Minuten bis 24 Stunden
    // Identische Klicks innerhalb einer Minute öffnen dieselbe Stripe-Sitzung.
    const ablauf = (Math.floor(Date.now() / 60000) + Math.min(24 * 60, Math.max(31, a.ablaufMin))) * 60;
    const schluessel = createHash("sha256").update(JSON.stringify({ ...a, ablaufMin: ablauf })).digest("hex");
    const s = await stripe<{ id: string; url: string }>("/checkout/sessions", {
      mode: "payment",
      "line_items[0][quantity]": 1,
      "line_items[0][price_data][currency]": "eur",
      "line_items[0][price_data][unit_amount]": a.betragCent,
      "line_items[0][price_data][product_data][name]": a.titel,
      customer_email: a.email,
      client_reference_id: a.ref,
      "metadata[zahlung]": a.ref,
      "payment_intent_data[metadata][zahlung]": a.ref,
      success_url: a.zurueck,
      cancel_url: a.abbruch,
      expires_at: ablauf,
      locale: "de",
    }, `checkout-${schluessel}`);
    return { id: s.id, url: s.url };
  },
  async erstatten(zahlungRef, betragCent, schluessel) {
    const versuche = testmodus();
    if (versuche) {
      versuche.push({ kanal: "zahlung", an: [zahlungRef], text: `Erstattung ${betragCent} Cent`, fehler: [] });
      return "test";
    }
    const r = await stripe<{ id: string }>("/refunds", { payment_intent: zahlungRef, amount: betragCent }, schluessel);
    return r.id;
  },
};

export function zahlungsdienst(): Zahlungsdienst | null {
  return KONFIGURIERT.zahlung ? stripeDienst : null;
}

export type ZahlungsEreignis = { art: "bezahlt"; ref: string; sitzung: string; zahlungRef: string; betragCent: number } | { art: "abgelaufen"; ref: string; sitzung: string } | { art: "sonstiges" };

/**
 * Prüft die Signatur des Webhooks (Kopf `stripe-signature`: t=…,v1=…, HMAC-SHA256 über „t.body“) und liest das
 * Ereignis. Älter als fünf Minuten gilt als Wiederholung von außen und wird abgelehnt. null = ungültig.
 */
export function webhookLesen(body: string, signatur: string | null, jetzt = Date.now()): ZahlungsEreignis | null {
  if (!signatur || !ENV.stripeWebhookSecret) return null;
  const teile = Object.fromEntries(signatur.split(",").map((x) => x.split("=") as [string, string]));
  const t = Number(teile.t);
  if (!t || Math.abs(jetzt / 1000 - t) > 300) return null;
  const erwartet = createHmac("sha256", ENV.stripeWebhookSecret).update(`${t}.${body}`).digest();
  const v1 = signatur
    .split(",")
    .filter((x) => x.startsWith("v1="))
    .map((x) => Buffer.from(x.slice(3), "hex"));
  if (!v1.some((s) => s.length === erwartet.length && timingSafeEqual(s, erwartet))) return null;
  const e = JSON.parse(body) as { type: string; data: { object: Record<string, unknown> } };
  const o = e.data.object;
  const ref = String(o.client_reference_id ?? (o.metadata as Record<string, string> | undefined)?.zahlung ?? "");
  if ((e.type === "checkout.session.completed" || e.type === "checkout.session.async_payment_succeeded") && o.payment_status === "paid" && o.currency === "eur") {
    return { art: "bezahlt", ref, sitzung: String(o.id), zahlungRef: String(o.payment_intent ?? ""), betragCent: Number(o.amount_total ?? 0) };
  }
  if (e.type === "checkout.session.expired") return { art: "abgelaufen", ref, sitzung: String(o.id) };
  return { art: "sonstiges" };
}
