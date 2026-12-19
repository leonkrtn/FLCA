import { Laedt, S } from "@/components/skelett";

/** Inhalt einer Kontoseite; Kopf und Reiter stehen schon (Layout). */
export default function Laden() {
  return (
    <Laedt className="grid gap-3 md:grid-cols-2">
      {Array.from({ length: 4 }, (_, i) => (
        <S key={i} className="h-36 rounded-lg" />
      ))}
    </Laedt>
  );
}
