import { Laedt, S } from "@/components/skelett";

/** Link zum Fahrzeugschein: dieselbe Spalte wie die fertige Seite. */
export default function Laden() {
  return (
    <Laedt className="rand pb-24 *:max-w-2xl pt-8 md:pt-14">
      <S className="mb-3 h-4 w-32" />
      <S className="mb-4 h-10 w-80 max-w-full md:h-12" />
      <S className="mb-8 h-6 w-full max-w-lg" />
      <S className="h-12 w-64" />
    </Laedt>
  );
}
