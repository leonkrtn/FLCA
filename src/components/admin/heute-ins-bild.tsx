"use client";

import { useEffect, useRef } from "react";

/**
 * Steht im waagerecht geschobenen Wochenplan in der Spalte von heute und holt sie an den linken Rand. Am Handy passen
 * zwei bis drei Tage ins Bild, ohne das stünde freitags der Montag da. `rand`: Breite der Uhrzeit-Spalte, die stehen bleibt.
 */
export function HeuteInsBild({ rand }: { rand: number }) {
  const ref = useRef<HTMLSpanElement>(null);
  useEffect(() => {
    const spalte = ref.current?.parentElement;
    const rahmen = spalte?.closest(".quer-scrollen");
    if (!spalte || !rahmen || rahmen.scrollWidth <= rahmen.clientWidth) return;
    rahmen.scrollLeft += spalte.getBoundingClientRect().left - rahmen.getBoundingClientRect().left - rand;
  }, [rand]);
  return <span ref={ref} hidden />;
}
