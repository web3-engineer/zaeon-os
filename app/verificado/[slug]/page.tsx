// /verificado/<slug> — a página PÚBLICA do selo "✓ Autor verificado" (P4): quem quiser confere de onde veio o selo.
import { notFound } from "next/navigation";
import { prisma } from "@/src/lib/prisma";
import { carregarSelo } from "@/lib/publicacao/selo";
import { modulosDaTrilha } from "@/lib/publicacao/server";

export const dynamic = "force-dynamic";

const data = (iso: string | null) => (iso ? new Date(iso).toLocaleDateString("pt-BR", { day: "2-digit", month: "long", year: "numeric" }) : "—");

export default async function Page({ params }: { params: { slug: string } }) {
  if (!/^[a-z0-9-]{1,80}$/.test(params.slug ?? "")) notFound();
  const p = await carregarSelo(prisma as never, params.slug, (c) => (modulosDaTrilha(c) ?? []).map((m) => m.id)).catch(() => null);
  if (!p) notFound();
  return (
    <main className="min-h-screen bg-[#060b16] px-4 py-12 text-sky-50">
      <article className="mx-auto max-w-xl rounded-2xl border border-emerald-300/30 bg-[#0a1628] p-6">
        <p className="font-mono text-[11px] font-black uppercase tracking-[0.2em] text-emerald-300">✓ Autor verificado</p>
        <h1 className="mt-2 text-2xl font-black leading-tight">{p.titulo}</h1>
        <p className="mt-1 text-sky-100/80">por {p.autor}</p>
        <dl className="mt-6 space-y-3 text-[14px]">
          <div><dt className="text-sky-200/60">Trilha concluída</dt><dd className="font-semibold">{p.trilha} · {data(p.trilhaConcluidaEm)}</dd></div>
          <div><dt className="text-sky-200/60">Prova oral do Examiner sobre o próprio texto</dt><dd className="font-semibold">aprovada com {p.nota} · {data(p.exameAprovadoEm)}</dd></div>
          <div><dt className="text-sky-200/60">Credencial na Solana</dt><dd className="font-semibold">{p.credencial.explorer ? <a className="text-cyan-300 underline" href={p.credencial.explorer} target="_blank" rel="noreferrer">ver no explorer</a> : p.credencial.status === "nenhuma" ? "—" : `em emissão (${p.credencial.status})`}</dd></div>
        </dl>
        <p className="mt-6 text-[12px] leading-relaxed text-sky-200/55">As provas da trilha são corrigidas no servidor da Zaeon, e o exame é feito sobre o texto do próprio autor. As perguntas e respostas do exame ficam só com o autor.</p>
      </article>
    </main>
  );
}
