import { Laedt, S } from "@/components/skelett";

/** Zwei Karten (Bereiche, Kontakt) wie auf der Seite. */
export default function Laden() {
  return (
    <Laedt className="grid gap-6 md:grid-cols-2">
      <S className="h-80 rounded-lg" />
      <S className="h-56 rounded-lg" />
    </Laedt>
  );
}
