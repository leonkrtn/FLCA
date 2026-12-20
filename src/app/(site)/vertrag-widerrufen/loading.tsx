import { Laedt, S } from "@/components/skelett";

/** Vertrag widerrufen: Überschrift, zwei Absätze und drei Felder in der schmalen Spalte der fertigen Seite. */
export default function Laden() {
  return (
    <Laedt className="rand pb-24 *:max-w-2xl pt-8 md:pt-14">
      <S className="mb-6 h-10 w-80 max-w-full md:h-12" />
      <S className="mb-2 h-5 w-full" />
      <S className="mb-2 h-5 w-full" />
      <S className="mb-8 h-5 w-2/3" />
      {[11, 24, 11].map((h, i) => (
        <div key={i} className="mb-5">
          <S className="mb-2 h-4 w-40" />
          <S className="rounded-md" style={{ height: `${h * 4}px` }} />
        </div>
      ))}
      <S className="h-11 w-48 rounded-md" />
    </Laedt>
  );
}
