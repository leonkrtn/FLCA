import { Gleiter, WeicherWechsel } from "@/components/bewegung";
import { Links, Rechts } from "@/components/icons";
import Link from "@/components/ort-link";
import { plusTage, wochenbeginn } from "@/lib/zeit";

const NAMEN = ["Mo", "Di", "Mi", "Do", "Fr", "Sa", "So"];

/**
 * Woche zum Antippen im Band des schwarzen Kopfs: Montag bis Samstag (Sonntag nur, wenn er gemeint ist), links und
 * rechts eine Woche weiter. Rot ist der gewählte Tag, heute steht in Weiß und fett da.
 */
export function TageBand({ tag, heute, ziel }: { tag: string; heute: string; ziel: (tag: string) => string }) {
  const montag = wochenbeginn(tag);
  const sonntag = plusTage(montag, 6);
  const tage = Array.from({ length: tag === sonntag || heute === sonntag ? 7 : 6 }, (_, i) => plusTage(montag, i));
  const pfeil = "grid h-12 w-7 shrink-0 place-items-center text-grau";
  return (
    <nav aria-label="Tag wählen" className="-mx-2 flex w-[calc(100%+1rem)] items-center">
      <Link href={ziel(plusTage(tag, -7))} aria-label="Woche zurück" className={pfeil}>
        <Links />
      </Link>
      <Gleiter als="div" className="gleiter-rot grid min-w-0 flex-1 auto-cols-fr grid-flow-col gap-1">
        {tage.map((t, i) => (
          <Link
            key={t}
            href={ziel(t)}
            aria-current={t === tag ? "date" : undefined}
            className={`gleit-teil flex h-12 flex-col items-center justify-center rounded ${t === heute ? "[--marke-ruhe:var(--color-tinte)]" : ""}`}
          >
            <span className="text-xs leading-4">{NAMEN[i]}</span>
            <span className="zahlen font-semibold leading-5">{Number(t.slice(8))}</span>
          </Link>
        ))}
      </Gleiter>
      <WeicherWechsel wert={tag} />
      <Link href={ziel(plusTage(tag, 7))} aria-label="Woche vor" className={pfeil}>
        <Rechts />
      </Link>
    </nav>
  );
}
