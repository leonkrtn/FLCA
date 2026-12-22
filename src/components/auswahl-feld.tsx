"use client";

import { type ComponentProps, useLayoutEffect, useRef } from "react";

/**
 * `<select>` mit gespeichertem Wert (`defaultValue`). Nach einer Formularaktion setzt React das Formular auf die
 * Startwerte zurück. Bei Eingabefeldern zieht es den Startwert mit, wenn der Server einen neuen liefert, bei `<select>`
 * nicht: Die Auswahl sprang nach dem Speichern auf den alten Wert, und das nächste Speichern schrieb ihn zurück.
 * Geändert wird nur der Startwert der Optionen; was inzwischen von Hand gewählt wurde, lässt der Browser stehen.
 */
export function AuswahlFeld({ defaultValue, ...rest }: ComponentProps<"select">) {
  const ref = useRef<HTMLSelectElement>(null);
  // Ohne Abhängigkeiten: Auch neu dazugekommene Optionen brauchen den richtigen Startwert
  useLayoutEffect(() => {
    if (!ref.current || defaultValue === undefined) return;
    const werte = (Array.isArray(defaultValue) ? defaultValue : [defaultValue]).map(String);
    for (const o of ref.current.options) {
      const start = werte.includes(o.value);
      if (o.defaultSelected !== start) o.defaultSelected = start;
    }
  });
  return <select ref={ref} defaultValue={defaultValue} {...rest} />;
}
