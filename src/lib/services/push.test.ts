import { beforeEach, describe, expect, it, vi } from "vitest";

const gesendet = vi.hoisted(() => [] as { endpoint: string; nachricht: Record<string, unknown> }[]);
const profile = vi.hoisted(() => [] as Record<string, unknown>[]);

vi.mock("server-only", () => ({}));
vi.mock("web-push", () => ({
  setVapidDetails: () => {},
  sendNotification: async (abo: { endpoint: string }, text: string) => void gesendet.push({ endpoint: abo.endpoint, nachricht: JSON.parse(text) }),
}));
vi.mock("../env", () => ({ ENV: { mailFrom: "", vapidPublicKey: "a", vapidPrivateKey: "b" }, KONFIGURIERT: { push: true } }));
vi.mock("../fehler", () => ({ fehlerMelden: async () => {} }));
// Nur, was pushSenden abfragt: Profile nach Rolle oder Kennung, ein Gerät je Person
vi.mock("../supabase/admin", () => ({
  db: () => ({
    from: (tabelle: string) => {
      const filter: [string, unknown[]][] = [];
      const anfrage = {
        select: () => anfrage,
        in: (spalte: string, werte: unknown[]) => (filter.push([spalte, werte]), anfrage),
        eq: (spalte: string, wert: unknown) => (filter.push([spalte, [wert]]), anfrage),
        then: (fertig: (r: { data: unknown[] }) => void) => {
          const zeilen = tabelle === "profile" ? profile : profile.map((p) => ({ id: `abo-${p.id}`, profil_id: p.id, endpoint: `https://push/${p.id}`, p256dh: "x", auth: "y" }));
          fertig({ data: zeilen.filter((z) => filter.every(([s, w]) => w.includes((z as Record<string, unknown>)[s]))) });
        },
      };
      return anfrage;
    },
  }),
}));

const { pushSenden } = await import("./push");
const an = () => gesendet.map((g) => g.endpoint.split("/").pop()).sort();

describe("pushSenden", () => {
  beforeEach(() => {
    gesendet.length = 0;
    profile.splice(0, profile.length, { id: "chef", rolle: "inhaber", aktiv: true, push_aus: ["geraete"] }, { id: "buero", rolle: "buero", aktiv: true, push_aus: [] }, { id: "tim", rolle: "mitarbeiter", aktiv: true, push_aus: [] }, { id: "weg", rolle: "buero", aktiv: false, push_aus: [] });
  });

  it("lässt aus, wer das Thema abgeschaltet hat", async () => {
    await pushSenden({ rollen: ["inhaber", "buero"] }, { titel: "Defekt", text: "", url: "/app", thema: "geraete" });
    expect(an()).toEqual(["buero"]);
  });

  it("schickt ohne Thema an alle Aktiven, auch ohne die Migration", async () => {
    for (const p of profile) delete p.push_aus;
    await pushSenden({ rollen: ["inhaber", "buero"] }, { titel: "Widerruf", text: "", url: "/app" });
    expect(an()).toEqual(["buero", "chef"]);
  });

  it("führt Mitarbeiter in die Team-App und verschickt nichts Internes mit", async () => {
    await pushSenden({ rollen: ["buero"], profile: ["tim"] }, { titel: "Defekt", text: "t", url: "/app/geraete/1", urlTeam: "/team/geraete/1", tag: "g", thema: "geraete" });
    const ziel = Object.fromEntries(gesendet.map((g) => [g.endpoint.split("/").pop(), g.nachricht]));
    expect(ziel.tim).toEqual({ titel: "Defekt", text: "t", tag: "g", url: "/team/geraete/1" });
    expect(ziel.buero).toMatchObject({ url: "/app/geraete/1" });
  });

  it("schickt an dieselbe Person nur einmal", async () => {
    await pushSenden({ rollen: ["buero"], profile: ["buero"] }, { titel: "x", text: "", url: "/app" });
    expect(an()).toEqual(["buero"]);
  });
});
