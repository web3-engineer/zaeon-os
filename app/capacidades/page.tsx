// Página pública: o que a Zaeon faz, com o arquivo que sustenta cada afirmação. Gerada do código, não de texto solto.
import type { Metadata } from "next";
import Link from "next/link";
import GlassPanel from "@/components/ui/GlassPanel";
import { vitrineDoServidor } from "@/lib/paridade/doServidor";
import { REPOSITORIO, RESUMO_DA_ZAEON, linkDoArquivo, porArea } from "@/lib/paridade/vitrine";

export const dynamic = "force-dynamic";
const titulo = "Capacidades da Zaeon: pesquisa, estudo e engenharia com código conferível";
export const metadata: Metadata = {
  title: titulo, description: RESUMO_DA_ZAEON, alternates: { canonical: "/capacidades" },
  openGraph: { type: "article", url: "/capacidades", siteName: "Zaeon", locale: "pt_BR", title: titulo, description: RESUMO_DA_ZAEON },
  twitter: { card: "summary", title: titulo, description: RESUMO_DA_ZAEON },
};

export default function Capacidades() {
  const v = vitrineDoServidor();
  return (
    <main className="dark" style={{ minHeight: "100dvh", padding: "112px clamp(16px,5vw,72px) 96px", background: "radial-gradient(1200px 600px at 50% -10%, rgba(139,92,246,0.16), transparent 60%), #07070d", color: "#e9e9f4" }}>
      <div style={{ maxWidth: 1040, margin: "0 auto" }}>
        <h1 style={{ margin: 0, fontSize: "clamp(30px,5vw,52px)", lineHeight: 1.08, fontWeight: 700, letterSpacing: "-0.02em" }}>O que a Zaeon faz, com o código à mostra</h1>
        <p style={{ margin: "18px 0 0", maxWidth: "62ch", fontSize: 17, lineHeight: 1.6, color: "#b9b9d0" }}>{RESUMO_DA_ZAEON}</p>
        <p style={{ margin: "12px 0 0", maxWidth: "62ch", fontSize: 15, lineHeight: 1.6, color: "#9595b4" }}>
          Cada item aponta para os arquivos que o sustentam no <a href={REPOSITORIO} style={{ color: "#22d3ee" }}>repositório aberto</a>. Um teste confere, a cada mudança, que esses arquivos existem e têm teste. A lista diz o que existe, não a profundidade de cada recurso.
        </p>

        {porArea(v.pilares).map((g) => (
          <section key={g.area} data-area={g.area} style={{ marginTop: 44 }}>
            <h2 style={{ margin: "0 0 14px", fontSize: 22, fontWeight: 650 }}>{g.area}</h2>
            <div style={{ display: "grid", gap: 14 }}>
              {g.pilares.map((p) => (
                <GlassPanel key={p.id} variant="inner" className="p-5">
                  <article data-pilar={p.id}>
                    <h3 style={{ margin: 0, fontSize: 16.5, lineHeight: 1.5, fontWeight: 550 }}>{p.afirmacao}.</h3>
                    {p.equivaleA.length > 0 && <p style={{ margin: "8px 0 0", fontSize: 13.5, color: "#9595b4" }}>Comparável ao que oferecem: {p.equivaleA.join(", ")}.</p>}
                    <p style={{ margin: "10px 0 0", fontSize: 13, lineHeight: 1.9 }}>
                      {p.arquivos.map((a) => <a key={a} href={linkDoArquivo(a)} rel="noopener" style={{ marginRight: 12, color: "#a78bfa", fontFamily: "var(--font-jetbrains-mono, ui-monospace, monospace)", wordBreak: "break-all" }}>{a}</a>)}
                    </p>
                  </article>
                </GlassPanel>
              ))}
            </div>
          </section>
        ))}

        {v.ferramentas.length > 0 && (
          <section data-ferramentas style={{ marginTop: 44 }}>
            <h2 style={{ margin: "0 0 6px", fontSize: 22, fontWeight: 650 }}>Ferramentas que o agente chama</h2>
            <p style={{ margin: "0 0 14px", fontSize: 14.5, color: "#9595b4" }}>{v.ferramentas.length} ferramentas no ar neste servidor, mais {v.skills} skills que o agente ativa quando o pedido combina.</p>
            <GlassPanel variant="inner" className="p-5">
              <dl style={{ margin: 0, display: "grid", gridTemplateColumns: "minmax(0,220px) minmax(0,1fr)", gap: "8px 18px", fontSize: 14, lineHeight: 1.55 }}>
                {v.ferramentas.map((f) => [<dt key={`${f.nome}:n`} style={{ color: "#22d3ee", fontFamily: "var(--font-jetbrains-mono, ui-monospace, monospace)", wordBreak: "break-all" }}>{f.nome}</dt>, <dd key={`${f.nome}:f`} style={{ margin: 0, color: "#c9c9de" }}>{f.faz}</dd>])}
              </dl>
            </GlassPanel>
          </section>
        )}

        <p style={{ margin: "44px 0 0", fontSize: 14.5, color: "#9595b4" }}>
          Para agentes: o mesmo conteúdo em texto está em <Link href="/llms.txt" style={{ color: "#22d3ee" }}>/llms.txt</Link>. A comparação linha a linha com 36 projetos abertos está em <a href={linkDoArquivo("docs/PLANO_PARIDADE.md")} style={{ color: "#22d3ee" }}>docs/PLANO_PARIDADE.md</a>.
        </p>
      </div>
    </main>
  );
}
