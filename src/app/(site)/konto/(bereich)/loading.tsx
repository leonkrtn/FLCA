import { Laedt, S } from "@/components/skelett";

/** Inhalt einer Kontoseite; Kopf und Reiter stehen schon (Layout). */
export default function Laden() {
  return (
    <Laedt className="grid gap-6">
      {["h-44", "h-28", "h-44"].map((h, i) => (
        <div key={i}>
          <S className="mb-2 h-6 w-32" />
          <S className={`${h} karte`} />
        </div>
      ))}
    </Laedt>
  );
}
