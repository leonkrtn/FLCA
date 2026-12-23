import Link from "next/link";
import { Logo } from "@/components/logo";

/** Anmeldung: Logo auf Schwarz, darunter eine weiße Karte mit genau einem roten Knopf. */
export function LoginKarte({ titel, children }: { titel: string; children: React.ReactNode }) {
  return (
    <main className="flex min-h-dvh flex-col items-center justify-center bg-graphit px-4 pb-10 pt-[max(2.5rem,env(safe-area-inset-top))]">
      <Link href="/" aria-label="Zur Website" className="mb-8 text-hell">
        <Logo className="h-24 w-auto" />
      </Link>
      <div className="hauptsache w-full max-w-sm rounded-xl bg-weiss p-6">
        <h1 className="schmal mb-6 text-2xl">{titel}</h1>
        {children}
      </div>
    </main>
  );
}
