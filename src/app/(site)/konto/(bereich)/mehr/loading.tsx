import { Laedt, S } from "@/components/skelett";

/** Listen und Kontakt wie auf der Seite. */
export default function Laden() {
  return (
    <Laedt className="grid items-start gap-6 md:grid-cols-2">
      {["h-42", "h-32", "h-70", "h-12"].map((h, i) => (
        <div key={i}>
          <S className="mb-2 h-6 w-32" />
          <S className={`${h} karte`} />
        </div>
      ))}
    </Laedt>
  );
}
