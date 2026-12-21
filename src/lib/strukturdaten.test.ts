import { describe, expect, it } from "vitest";
import { alsJsonLd, werkstattDaten, type StrukturQuelle } from "./strukturdaten";

const quelle: StrukturQuelle = {
  siteUrl: "https://www.flcautomotive.de/",
  firma: { name: "FLC Automotive", strasse: "Musterstr. 1", plz: "63128", ort: "Dietzenbach", telefon: "06074 123", email: "", instagram: "@flc" },
  oeffnungszeiten: { "1": [["08:30", "13:00"], ["14:00", "18:00"]], "6": [["09:00", "13:00"]], "7": [] },
  standort: { lat: 50.01, lng: 8.79 },
  leistungen: [
    { slug: "radwechsel", name: "Radwechsel", kurz: "inkl. Auswuchten", preis_cent: 4000, preis_ab: false },
    { slug: "hohlraum", name: "Hohlraumversiegelung", kurz: "", preis_cent: 20000, preis_ab: true },
    { slug: "inspektion", name: "Inspektion", kurz: "", preis_cent: null, preis_ab: false },
  ],
};

describe("Strukturdaten der Werkstatt", () => {
  // Über JSON wie im Browser, dann ohne Typ prüfbar
  const d = JSON.parse(alsJsonLd(werkstattDaten(quelle)));

  it("Werkstatt mit Anschrift, Telefon und Adresse ohne doppelten Schrägstrich", () => {
    expect(d["@type"]).toBe("AutoRepair");
    expect(d.url).toBe("https://www.flcautomotive.de/");
    expect(d.address.postalCode).toBe("63128");
    expect(d.telephone).toBe("06074 123");
    expect(d.email).toBeUndefined();
    expect(d.sameAs).toEqual(["https://www.instagram.com/flc/"]);
    expect(d.geo.latitude).toBe(50.01);
  });

  it("je Zeitfenster eine Öffnungszeit, geschlossene Tage fehlen", () => {
    expect(d.openingHoursSpecification).toHaveLength(3);
    expect(d.openingHoursSpecification[0]).toMatchObject({ dayOfWeek: "https://schema.org/Monday", opens: "08:30", closes: "13:00" });
    expect(d.openingHoursSpecification[2].dayOfWeek).toBe("https://schema.org/Saturday");
  });

  it("Festpreis als Preis, „ab“ als Mindestpreis, ohne Preis gar nicht", () => {
    const liste = d.hasOfferCatalog.itemListElement;
    expect(liste).toHaveLength(2);
    expect(liste[0].price).toBe("40.00");
    expect(liste[1].price).toBeUndefined();
    expect(liste[1].priceSpecification.minPrice).toBe("200.00");
    expect(liste[0].itemOffered.url).toBe("https://www.flcautomotive.de/leistungen/radwechsel");
  });

  it("ohne Standort kein geo", () => {
    expect((werkstattDaten({ ...quelle, standort: { lat: null, lng: null } }) as Record<string, unknown>).geo).toBeUndefined();
  });

  it("maskiert spitze Klammern", () => {
    expect(alsJsonLd({ name: "</script><b>" })).not.toContain("<");
  });
});
