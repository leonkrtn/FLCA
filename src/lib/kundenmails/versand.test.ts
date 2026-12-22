import { expect, it, vi } from "vitest";
import { automatischSenden, versand } from "./versand";

const { senden, update, rpc } = vi.hoisted(() => ({ senden: vi.fn(), update: vi.fn(), rpc: vi.fn() }));
vi.mock("../fehler", () => ({ fehlerMelden: vi.fn() }));
vi.mock("../services/email", () => ({ mailer: () => ({ senden }) }));
vi.mock("../supabase/admin", () => ({
  db: () => ({ rpc, from: () => ({ update }) }),
}));

it("meldet den DATEV-Monat erst nach erfolgreichem Versand als erledigt", async () => {
  rpc.mockResolvedValueOnce({ data: "eins" }).mockResolvedValueOnce({ data: "zwei" });
  const kette = { eq: vi.fn().mockReturnThis(), select: () => ({ data: [{ art: "datev" }] }) };
  update.mockReturnValue(kette);
  senden.mockResolvedValueOnce({ ok: false, fehler: "Timeout" }).mockResolvedValueOnce({ ok: true });
  const lauf = () => versand("datev", "2026-11", (key) => automatischSenden(key, { an: "test@example.org", betreff: "DATEV", text: "Test" }));
  expect(await lauf()).toBe("fehlgeschlagen");
  expect(update).not.toHaveBeenCalled();
  expect(await lauf()).toBe("gesendet");
  expect(update).toHaveBeenCalledTimes(1);
  expect(kette.eq).toHaveBeenCalledWith("versuch", "zwei");
  expect(senden.mock.calls.map(([mail]) => mail.schluessel)).toEqual(["datev/2026-11", "datev/2026-11"]);
});
