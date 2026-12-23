import { beforeEach, describe, expect, it, vi } from "vitest";

const stand = vi.hoisted(() => ({ token: "" as string | undefined, nutzer: null as { id: string; email: string } | null, geladen: [] as string[], kaputt: false }));

vi.mock("server-only", () => ({}));
vi.mock("next/headers", () => ({ headers: async () => new Headers() }));
vi.mock("./env", () => ({ KONFIGURIERT: { supabase: true, supabaseAdmin: true }, ENV: {} }));
vi.mock("./einstellungen", () => ({ einstellungen: async () => ({}) }));
vi.mock("./supabase/server", () => ({
  sitzung: async () => ({
    auth: {
      getSession: async () => ({ data: { session: stand.token ? { access_token: stand.token } : null } }),
      getUser: async () => ({ data: { user: stand.nutzer } }),
    },
  }),
}));
vi.mock("./supabase/admin", () => ({
  db: () => ({
    from: () => ({
      select: () => ({
        eq: (_: string, id: string) => ({
          maybeSingle: async () => {
            stand.geladen.push(id);
            if (stand.kaputt) throw new Error("Datenbank weg");
            return { data: { name: id === INHABER ? "Inhaber" : "Mia", rolle: id === INHABER ? "inhaber" : "mitarbeiter", aktiv: true, zeiterfassung: false } };
          },
        }),
      }),
    }),
  }),
}));

import { aktuellerBenutzer, kennungAusToken } from "./auth";

const INHABER = "00000000-0000-4000-8000-000000000001";
const MIA = "00000000-0000-4000-8000-000000000002";
const token = (inhalt: unknown) => `kopf.${Buffer.from(JSON.stringify(inhalt)).toString("base64url")}.unterschrift`;

beforeEach(() => Object.assign(stand, { token: token({ sub: MIA }), nutzer: { id: MIA, email: "mia@test.local" }, geladen: [], kaputt: false }));

describe("aktuellerBenutzer", () => {
  it("lädt das Profil nur einmal, wenn Token und Auth-Server dieselbe Person nennen", async () => {
    expect(await aktuellerBenutzer()).toMatchObject({ id: MIA, name: "Mia", rolle: "mitarbeiter" });
    expect(stand.geladen).toEqual([MIA]);
  });
  it("glaubt nur dem Auth-Server: Ein gefälschtes Token gibt nie die Rolle einer anderen Person", async () => {
    stand.token = token({ sub: INHABER });
    expect(await aktuellerBenutzer()).toMatchObject({ id: MIA, name: "Mia", rolle: "mitarbeiter" });
  });
  it("ohne bestätigte Anmeldung niemand, auch wenn das Token ein Profil nennt oder die Datenbank ausfällt", async () => {
    stand.nutzer = null;
    expect(await aktuellerBenutzer()).toBeNull();
    stand.kaputt = true;
    expect(await aktuellerBenutzer()).toBeNull();
  });
  it("meldet einen Datenbankfehler, statt die Person ohne Rolle dastehen zu lassen", async () => {
    stand.kaputt = true;
    await expect(aktuellerBenutzer()).rejects.toThrow("Datenbank weg");
  });
});

describe("kennungAusToken", () => {
  it("liest nur eine gültige Konto-ID", () => {
    expect(kennungAusToken(token({ sub: MIA }))).toBe(MIA);
    for (const t of [undefined, "", "a.b.c", token({}), token({ sub: "x' or 1=1" }), token(null)]) expect(kennungAusToken(t)).toBeNull();
  });
});
