import type { Termin } from "./termine";

export const TERMIN_TON: Record<Termin["status"], "warnung" | "dunkel" | "hell" | "ok" | "neutral"> = {
  ungeplant: "neutral",
  angefragt: "warnung",
  bestaetigt: "ok",
  abgelehnt: "hell",
  storniert: "hell",
  erledigt: "neutral",
  nicht_erschienen: "hell",
};
