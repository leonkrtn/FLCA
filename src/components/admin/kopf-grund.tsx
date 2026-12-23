/** Schwarze Fläche hinter dem Kopf über die ganze Breite. Der Schatten malt links und rechts weiter, clip-path hält ihn in der Höhe. */
export function KopfGrund() {
  return <div aria-hidden className="absolute inset-0 -z-10 bg-graphit shadow-[0_0_0_100vmax_var(--color-graphit)] [clip-path:inset(0_-100vmax)]" />;
}
