"use client";

/**
 * DiagramaMermaid — o diagrama da skill `diagrama-mermaid` desenhado no chat. Quem desenha é o
 * Mermaid (MIT), carregado sob demanda: a biblioteca é grande e só entra na página de quem recebe
 * um diagrama.
 *
 * Aceita o objeto JSON da skill (`json`) ou o código Mermaid direto (`codigo`, do bloco ```mermaid).
 * Os dois passam por lib/chat/diagrama: só os cinco tipos que a skill ensina, sem diretiva de
 * configuração. O Mermaid roda com `securityLevel: "strict"` — rótulo é texto, clique é desligado —
 * e é dele o SVG que entra na página.
 *
 * Antes de a biblioteca carregar, e se o desenho falhar (sintaxe que o Mermaid recusa), o código do
 * diagrama fica na tela: o aluno nunca recebe um espaço em branco.
 */
import { conferirDesenho, pedidoDeConserto } from "@/lib/chat/conferirDesenho";
import { EVT_PREENCHER_CHAT } from "@/lib/onboarding/tourSala";
import { useEffect, useId, useMemo, useState, useSyncExternalStore } from "react";
import { diferencaDeDiagramas, ouvirVersoes, registrarVersao, versoesDe } from "@/lib/chat/diagramaVersoes";
import { parseDiagrama, validarMermaid, type Diagrama } from "@/lib/chat/diagrama";
import { fluxogramaParaDrawio } from "@/lib/chat/diagramaDrawio";

type MermaidMod = {
  initialize(cfg: Record<string, unknown>): void;
  render(id: string, codigo: string): Promise<{ svg: string }>;
};

let promessa: Promise<MermaidMod> | null = null;
function carregarMermaid(): Promise<MermaidMod> {
  if (!promessa) {
    promessa = import("mermaid").then((m) => {
      const mermaid = ((m as unknown as { default?: MermaidMod }).default ?? (m as unknown as MermaidMod));
      // strict: rótulos são texto (sem HTML do modelo) e `click` não faz nada
      mermaid.initialize({ startOnLoad: false, securityLevel: "strict", theme: "neutral", suppressErrorRendering: true });
      return mermaid;
    });
    promessa.catch(() => { promessa = null; });   // falhou a rede: a próxima figura tenta de novo
  }
  return promessa;
}

type Lido = { ok: true; diagrama: Diagrama } | { ok: false; erro: string };

function ler(json?: string, codigo?: string): Lido {
  if (json !== undefined) return parseDiagrama(json);
  const v = validarMermaid(codigo ?? "");
  return v.ok ? { ok: true, diagrama: { titulo: "", tipo: v.tipo, mermaid: v.mermaid, leitura: "" } } : v;
}

function baixarDrawio(d: Diagrama) {
  const r = fluxogramaParaDrawio(d.mermaid, d.titulo); if (!r.ok) return;
  const url = URL.createObjectURL(new Blob([r.xml], { type: "application/xml" })), a = document.createElement("a");
  a.href = url; a.download = `${(d.titulo || "diagrama").normalize("NFD").replace(/[^\w ]+/g, "").trim().replace(/\s+/g, "-").slice(0, 60).toLowerCase() || "diagrama"}.drawio`; a.click(); URL.revokeObjectURL(url);
}

export default function DiagramaMermaid({ json, codigo }: { json?: string; codigo?: string }) {
  const r = useMemo(() => ler(json, codigo), [json, codigo]);
  const id = `z-diagrama-${useId().replace(/[^a-zA-Z0-9_-]/g, "")}`;
  const [svg, setSvg] = useState<string | null>(null);
  const [falhou, setFalhou] = useState(false);

  useEffect(() => {
    if (!r.ok) return;
    let vivo = true;
    setSvg(null); setFalhou(false);
    carregarMermaid()
      .then((mermaid) => mermaid.render(id, r.diagrama.mermaid))
      .then(({ svg }) => { if (vivo) setSvg(svg); })
      .catch(() => { if (vivo) setFalhou(true); });
    return () => { vivo = false; };
  }, [r, id]);

  // versões deste diagrama na conversa: a fila é pelo título (lib/chat/diagramaVersoes)
  const titulo = r.ok ? r.diagrama.titulo : "", codigoAtual = r.ok ? r.diagrama.mermaid.trim() : "";
  useEffect(() => { if (titulo && codigoAtual) registrarVersao(titulo, codigoAtual); }, [titulo, codigoAtual]);
  const versoes = useSyncExternalStore(ouvirVersoes, () => versoesDe(titulo), () => versoesDe(""));
  const [verAnterior, setVerAnterior] = useState(false);
  // conferência do desenho (lib/chat/conferirDesenho): regras fixas sobre o código, só para fluxograma
  const pontos = useMemo(() => (codigoAtual ? conferirDesenho(codigoAtual) : []), [codigoAtual]);

  if (!r.ok) {
    return (
      <div data-diagrama-erro className="my-2 rounded-xl border border-amber-300/50 bg-amber-50/60 dark:bg-amber-400/[0.07] px-3 py-2 text-[12px] text-amber-800 dark:text-amber-200">
        Não consegui desenhar este diagrama ({r.erro}).
      </div>
    );
  }

  const d = r.diagrama;
  return (
    <figure data-diagrama={d.tipo} className="my-3 w-full max-w-[680px]">
      {d.titulo && <figcaption className="mb-1 text-[12px] font-semibold text-slate-700 dark:text-white/80">{d.titulo}</figcaption>}
      {svg ? (
        <div
          data-diagrama-svg
          role="img"
          aria-label={d.titulo ? `Diagrama: ${d.titulo}` : "Diagrama"}
          className="overflow-x-auto rounded-xl border border-slate-200 dark:border-white/10 bg-white p-3 [&_svg]:mx-auto [&_svg]:h-auto [&_svg]:max-w-full"
          dangerouslySetInnerHTML={{ __html: svg }}
        />
      ) : (
        <pre data-diagrama-codigo className="overflow-x-auto rounded-xl border border-slate-200 dark:border-white/10 bg-black/[0.04] dark:bg-white/[0.05] p-3 font-mono text-[12px] leading-[1.5] text-slate-700 dark:text-white/75">{d.mermaid}</pre>
      )}
      {falhou && <p className="mt-1 text-[12px] text-amber-800 dark:text-amber-200">Não foi possível desenhar; o código do diagrama está acima.</p>}
      {d.tipo === "flowchart" && <button type="button" data-diagrama-drawio onClick={() => baixarDrawio(d)} title="Baixa o fluxograma num arquivo que o draw.io (diagrams.net) abre, para mover e editar as formas" className="mt-1.5 rounded border border-slate-300 px-2 py-0.5 text-[12px] text-slate-600 focus:outline-none focus-visible:ring-2 focus-visible:ring-cyan-400/60 dark:border-white/15 dark:text-white/60">Baixar para editar no draw.io</button>}
      {d.leitura && <p className="mt-1.5 text-[12px] leading-[1.5] text-slate-600 dark:text-white/60">{d.leitura}</p>}
      {pontos.length > 0 && (
        <details data-diagrama-conferencia className="mt-1.5 text-[12px] leading-[1.5] text-slate-600 dark:text-white/60">
          <summary className="w-fit cursor-pointer select-none rounded focus:outline-none focus-visible:ring-2 focus-visible:ring-cyan-400/60">Conferência do desenho: {pontos.length === 1 ? "1 ponto a olhar" : `${pontos.length} pontos a olhar`}</summary>
          <ul className="mt-1 list-disc space-y-0.5 pl-5">{pontos.map((p, k) => <li key={k} data-ponto={p.tipo}>{p.texto}</li>)}</ul>
          <button type="button" data-diagrama-consertar onClick={() => window.dispatchEvent(new CustomEvent(EVT_PREENCHER_CHAT, { detail: { texto: pedidoDeConserto(d.titulo, pontos) } }))} title="Escreve o pedido de correção na caixa de mensagem; você lê, ajusta e manda" className="mt-1.5 rounded border border-slate-300 px-2 py-0.5 focus:outline-none focus-visible:ring-2 focus-visible:ring-cyan-400/60 dark:border-white/15">Pedir a correção</button>
        </details>
      )}
      {(() => {
        const i = versoes.indexOf(codigoAtual); if (i < 1) return null;
        const anterior = versoes[i - 1]!, dif = diferencaDeDiagramas(anterior, codigoAtual);
        return (
          <details data-diagrama-versoes className="mt-1.5 text-[12px] leading-[1.5] text-slate-600 dark:text-white/60">
            <summary className="w-fit cursor-pointer select-none rounded focus:outline-none focus-visible:ring-2 focus-visible:ring-cyan-400/60">Versão {i + 1} de {versoes.length}: o que mudou</summary>
            {dif.entraram.length || dif.sairam.length ? (
              <ul className="mt-1 space-y-0.5 font-mono text-[11.5px]">
                {dif.entraram.map((l, k) => <li key={`e${k}`}><span className="font-sans font-semibold text-emerald-700 dark:text-emerald-300">Entrou:</span> {l}</li>)}
                {dif.sairam.map((l, k) => <li key={`s${k}`}><span className="font-sans font-semibold text-rose-700 dark:text-rose-300">Saiu:</span> {l}</li>)}
              </ul>
            ) : <p className="mt-1">Só mudou a arrumação do código; o desenho é o mesmo.</p>}
            <button type="button" aria-expanded={verAnterior} onClick={() => setVerAnterior((v) => !v)} className="mt-1.5 rounded border border-slate-300 px-2 py-0.5 focus:outline-none focus-visible:ring-2 focus-visible:ring-cyan-400/60 dark:border-white/15">{verAnterior ? "Esconder a versão anterior" : "Ver a versão anterior"}</button>
            {verAnterior && <DiagramaMermaid codigo={anterior} />}
          </details>
        );
      })()}
    </figure>
  );
}
