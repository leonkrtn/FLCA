const SEITE = 1000;

/** Alle Zeilen einer Abfrage, in Seiten zu 1000 (mehr gibt Supabase je Abfrage nicht heraus). */
export async function alle<T>(abfrage: (von: number, bis: number) => PromiseLike<{ data: unknown[] | null }>): Promise<T[]> {
  const zeilen: T[] = [];
  for (let ab = 0; ; ab += SEITE) {
    const { data } = await abfrage(ab, ab + SEITE - 1);
    zeilen.push(...((data ?? []) as T[]));
    if (!data || data.length < SEITE) return zeilen;
  }
}
