"use client";

import NextLink from "next/link";
import { usePathname } from "next/navigation";
import type { ComponentProps } from "react";
import { fuerOrt, inDerApp } from "@/lib/app-pfad";

/**
 * Link für alles, was Verwaltung, Werkstatt-App und Team-App gemeinsam nutzen: In der Werkstatt-App führt
 * `/admin/kunden/…` auf `/app/kunden/…` (siehe `src/lib/app-pfad.ts`). Heißt beim Einbinden `Link` wie der von Next.
 */
export default function OrtLink({ href, ...rest }: ComponentProps<typeof NextLink>) {
  const pfad = usePathname();
  if (typeof href !== "string") return <NextLink href={href} {...rest} />;
  const ziel = fuerOrt(href, pfad);
  // Auf dem Home-Bildschirm gibt es keine Tabs: Eine Seite der App bleibt in der App, auch wo der Rechner einen neuen Tab öffnet
  return <NextLink href={ziel} {...rest} target={inDerApp(pfad) && inDerApp(ziel) ? undefined : rest.target} />;
}

/** Dasselbe für `router.push` und Bausteine, die in der App anders aussehen. */
export function useOrt(): { app: boolean; ziel: (href: string) => string } {
  const pfad = usePathname();
  return { app: inDerApp(pfad), ziel: (href) => fuerOrt(href, pfad) };
}
