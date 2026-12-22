import { expect, it, vi } from "vitest";
import { scheinLoeschen } from "./fahrzeugschein";

const { remove, update } = vi.hoisted(() => ({ remove: vi.fn(), update: vi.fn() }));
vi.mock("./supabase/admin", () => ({
  db: () => ({
    from: () => ({
      select: () => ({ eq: () => ({ maybeSingle: () => ({ data: { schein_pfad: "fahrzeug/test.pdf" } }) }) }),
      update,
    }),
    storage: { from: () => ({ remove }) },
  }),
}));

it("behält den Pfad bei Speicherfehlern und löscht keinen inzwischen ersetzten Verweis", async () => {
  const fehler = new Error("Speicher nicht erreichbar");
  remove.mockResolvedValueOnce({ error: fehler }).mockResolvedValueOnce({ error: null });
  await expect(scheinLoeschen("id")).rejects.toThrow(fehler);
  expect(update).not.toHaveBeenCalled();
  const eq = vi.fn().mockReturnThis();
  update.mockReturnValue({ eq });
  await scheinLoeschen("id");
  expect(eq).toHaveBeenCalledWith("schein_pfad", "fahrzeug/test.pdf");
});
