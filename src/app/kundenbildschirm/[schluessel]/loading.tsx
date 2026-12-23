/** Beim Öffnen schwarze Tafel und heller Grund, kein Gerüst einer Verwaltungsseite. */
export default function Laden() {
  return (
    <div className="grid min-h-dvh grid-rows-[16rem_1fr] bg-graphit lg:grid-cols-[minmax(20rem,38%)_minmax(0,1fr)] lg:grid-rows-1">
      <div />
      <div className="rounded-t-[2rem] bg-boden lg:rounded-l-[2rem] lg:rounded-tr-none" />
    </div>
  );
}
