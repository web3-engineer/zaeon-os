"use client";
/**
 * A MEMÓRIA: o que os agentes guardaram da pessoa (conversas) e o que ficou dos estudos, como neurônios num cérebro.
 * Tocar num neurônio mostra a memória, o trecho da obra e a obra; tocar numa lombada mostra as memórias que ela sustenta.
 * Os livros em si (estantes, leitura) moram na Biblioteca (components/obras/Estantes); aqui eles só aparecem como apoio.
 * Não busca nada: recebe o grafo e a estante prontos (a página viva usa BibliotecaViva; a prévia, dados de exemplo).
 */
import { useMemo, useState } from "react";
import { fraseDasProvas, provasDe, type Proposta } from "@/lib/obras/destilar";
import { saudeDaMemoria } from "@/lib/obras/saude";
import { memoriaEmMarkdown, nomeDoArquivoDaMemoria, TIPO_MD } from "@/lib/obras/memoriaEmArquivo";
import { memoriaEmWiki, nomeDaWiki } from "@/lib/obras/memoriaEmWiki";
import { GlassPanel } from "@/components/ui/GlassPanel";
import LiquidGlassButton from "@/components/ui/LiquidGlassButton";
import { NOME_ORIGEM, recortarPorOrigem, ROTULO_SUSTENTO, SUSTENTOS, type GrafoDaMemoria, type OrigemDaMemoria, type Sustento } from "@/lib/obras/grafo";
import { NOME_PRATELEIRA, PRATELEIRAS, type LivroNaEstante, type Localizador, type Prateleira } from "@/lib/obras/tipos";
import CamadasDaMemoria from "./CamadasDaMemoria";
import CerebroDaMemoria, { type Escolha } from "./CerebroDaMemoria";
import { COR_SUSTENTO, CSS_OBRAS, SERIFA, T } from "./estilo";

type Props = {
  /** o grafo inteiro; a tela recorta por origem (conversas, estudos) */
  grafo: GrafoDaMemoria;
  /** onde ficam a Biblioteca e a leitura de uma obra (a prévia sem login aponta para as páginas zz) */
  hrefBiblioteca?: string;
  hrefLer?: (obraId: string) => string;
  livros: LivroNaEstante[];
  aoMover?: (obraId: string, prateleira: Prateleira) => void;
  aoTirar?: (obraId: string) => void;
  /** a pessoa manda na própria memória: esquecer de vez, ou desfazer a ligação com uma obra */
  aoEsquecer?: (memoriaId: string) => void;
  aoDesligar?: (memoriaId: string, obraId: string) => void;
  /** corrigir o texto de uma memória de conversa; devolve o recado quando não deu */
  aoCorrigir?: (memoriaId: string, texto: string) => Promise<string | null>;
  /** destilar: pedir as propostas de crença (ou o recado de erro) e aprovar uma */
  aoDestilar?: () => Promise<Proposta[] | string>;
  aoAprovar?: (p: Proposta) => Promise<string | null>;
};

/** Destilar: a IA propõe juntar memórias que dizem o mesmo numa crença; a pessoa aprova uma a uma. */
function Destilar({ aoDestilar, aoAprovar }: { aoDestilar: NonNullable<Props["aoDestilar"]>; aoAprovar?: Props["aoAprovar"] }) {
  const [e, setE] = useState<{ fase: "parado" | "pensando" | "pronto"; propostas?: Proposta[]; recado?: string }>({ fase: "parado" });
  const pedir = async () => { setE({ fase: "pensando" }); const r = await aoDestilar(); setE(typeof r === "string" ? { fase: "parado", recado: r } : { fase: "pronto", propostas: r }); };
  const aprovar = async (p: Proposta) => {
    const recado = aoAprovar ? await aoAprovar(p) : "Nesta prévia nada é gravado.";
    setE((a) => (recado ? { ...a, recado } : { ...a, recado: undefined, propostas: a.propostas?.filter((x) => x !== p) }));
  };
  return (
    <div style={{ margin: "12px 0 0" }}>
      {e.fase !== "pronto" ? <button type="button" onClick={() => void pedir()} disabled={e.fase === "pensando"} style={{ border: `1px solid ${T.linha}`, borderRadius: 999, background: "rgba(255,255,255,0.06)", color: T.tinta, padding: "6px 14px", fontSize: 13, cursor: "pointer" }}>{e.fase === "pensando" ? "Procurando o que juntar…" : "Juntar memórias parecidas"}</button> : null}
      {e.recado ? <p role="alert" style={{ margin: "8px 0 0", fontSize: 12.5, color: T.suave }}>{e.recado}</p> : null}
      {e.fase === "pronto" && !e.propostas?.length ? <p role="status" style={{ margin: "8px 0 0", fontSize: 13, color: T.suave }}>Nada para juntar agora.</p> : null}
      {e.propostas?.map((p, i) => (
        <div key={i} style={{ margin: "12px 0 0", padding: 12, borderRadius: 14, border: `1px solid ${T.linha}`, background: "rgba(255,255,255,0.03)" }}>
          <p style={{ margin: 0, fontSize: 14.5, lineHeight: 1.5 }}>{p.crenca}</p>
          <p style={{ margin: "6px 0 0", fontSize: 12, color: T.fraca }}>Junta {p.memorias.length} memórias. {fraseDasProvas(p.provas)}</p>
          <details style={{ margin: "6px 0 0" }}>
            <summary style={{ cursor: "pointer", fontSize: 12.5, color: T.suave }}>Ver as memórias que entram</summary>
            <ul style={{ margin: "6px 0 0", paddingLeft: 18, display: "grid", gap: 4, fontSize: 12.5, color: T.suave, lineHeight: 1.45 }}>{p.memorias.map((m) => <li key={m.id}>{m.texto}</li>)}</ul>
          </details>
          <p style={{ margin: "10px 0 0", display: "flex", gap: 12, fontSize: 12.5 }}>
            <button type="button" onClick={() => void aprovar(p)} style={{ border: `1px solid ${T.linha}`, borderRadius: 999, background: "rgba(255,255,255,0.1)", color: T.tinta, padding: "5px 12px", fontSize: 12.5, cursor: "pointer" }}>Juntar nesta frase</button>
            <button type="button" onClick={() => setE((a) => ({ ...a, propostas: a.propostas?.filter((x) => x !== p) }))} style={ACAO_DISCRETA}>Deixar como está</button>
          </p>
        </div>
      ))}
    </div>
  );
}

/** A saúde da memória: o que pede atenção, com um toque que leva à memória. */
function Saude({ grafo, aoAbrir, aoDestilar, aoAprovar }: { grafo: GrafoDaMemoria; aoAbrir: (id: string) => void; aoDestilar?: Props["aoDestilar"]; aoAprovar?: Props["aoAprovar"] }) {
  const s = useMemo(() => saudeDaMemoria(grafo), [grafo]);
  const texto = (id: string) => grafo.neuronios.find((n) => n.id === id)?.texto ?? "";
  const grupos: { nome: string; explica: string; ids: string[] }[] = [
    { nome: "Repetidas", explica: "Dizem o mesmo que outra memória. Dá para esquecer uma delas.", ids: s.repetidas.flatMap((g) => g.slice(1)) },
    { nome: "Contestadas", explica: "O Conselho encontrou fonte que diz o contrário.", ids: s.contestadas },
    { nome: "Apoiadas em obra retratada", explica: "A obra foi retirada pela revista; a memória perdeu o apoio.", ids: s.retratadas.map((r) => r.memoria) },
  ].filter((g) => g.ids.length);
  return (
    <section aria-label="Saúde da memória" style={{ margin: "0 0 18px", paddingBottom: 16, borderBottom: `1px solid ${T.linha}` }}>
      <p style={{ margin: 0, fontSize: 12.5, color: T.fraca }}>Saúde da memória</p>
      <p style={{ margin: "4px 0 0", fontFamily: SERIFA, fontSize: 26, lineHeight: 1.1 }}>{s.nota}%</p>
      <p style={{ margin: "6px 0 0", fontSize: 13, lineHeight: 1.5, color: T.suave }}>
        {grupos.length ? `${s.total} memórias, ${new Set(grupos.flatMap((g) => g.ids)).size} pedem atenção.` : `${s.total} memórias, nenhuma pede atenção.`}
        {s.semFonte.length ? ` ${s.semFonte.length} não têm obra por trás, o que é comum em conversa.` : ""}
      </p>
      {grupos.map((g) => (
        <details key={g.nome} style={{ margin: "10px 0 0" }}>
          <summary style={{ cursor: "pointer", fontSize: 13.5 }}>{g.nome} ({g.ids.length})</summary>
          <p style={{ margin: "6px 0 0", fontSize: 12.5, color: T.fraca }}>{g.explica}</p>
          <ul style={{ listStyle: "none", margin: "6px 0 0", padding: 0, display: "grid", gap: 6 }}>
            {g.ids.slice(0, 12).map((id) => (
              <li key={id}><button type="button" onClick={() => aoAbrir(id)} style={{ ...ACAO_DISCRETA, color: T.suave, fontSize: 13, textAlign: "left", textDecoration: "none", lineHeight: 1.4 }}>{texto(id).slice(0, 110)}{texto(id).length > 110 ? "…" : ""}</button></li>
            ))}
          </ul>
        </details>
      ))}
      {aoDestilar ? <Destilar aoDestilar={aoDestilar} aoAprovar={aoAprovar} /> : null}
    </section>
  );
}

const onde = (l?: Localizador): string =>
  !l ? "" : [l.pagina ? `p. ${l.pagina}` : "", l.secao ? l.secao : "", l.paragrafo ? `§ ${l.paragrafo}` : ""].filter(Boolean).join(", ");
const autoria = (o: { autores: string[]; ano?: number }): string =>
  [o.autores.length > 2 ? `${o.autores[0]} et al.` : o.autores.join(" e "), o.ano ? String(o.ano) : ""].filter(Boolean).join(", ");
/** Para onde "Abrir a obra" leva: a leitura livre, depois o DOI, depois a página. Sempre https (conferido no servidor). */
const enderecoDe = (o: LivroNaEstante): string | undefined => o.lerUrl ?? o.pdfUrl ?? (o.doi ? `https://doi.org/${o.doi}` : o.url);
const ESTADO_OBRA = { identificada: "Achada em catálogo", declarada: "Citada pela IA, ainda sem registro em catálogo", retratada: "Retratada pela revista" } as const;

const ACAO_DISCRETA = { background: "none", border: 0, padding: 0, color: T.fraca, fontSize: 12, cursor: "pointer", textDecoration: "underline", textUnderlineOffset: 3 } as const;

function Ponto({ cor, oco }: { cor: string; oco?: boolean }) {
  return <span aria-hidden style={{ display: "inline-block", width: 9, height: 9, borderRadius: 9, background: oco ? "transparent" : cor, border: `1.5px solid ${cor}`, flex: "none" }} />;
}

const ORIGENS: readonly OrigemDaMemoria[] = ["conversa", "estudo"];

/** junta as páginas da wiki num zip (o jszip só é carregado quando a pessoa pede) e entrega para baixar */
async function baixarWiki(grafo: GrafoDaMemoria): Promise<void> {
  const JSZip = (await import("jszip")).default, zip = new JSZip();
  for (const p of memoriaEmWiki(grafo)) zip.file(p.caminho, p.texto);
  const url = URL.createObjectURL(await zip.generateAsync({ type: "blob" })), a = document.createElement("a");
  a.href = url; a.download = nomeDaWiki(); a.click(); setTimeout(() => URL.revokeObjectURL(url), 1000);
}

export default function Memoria({ grafo: inteiro, livros, hrefBiblioteca = "/biblioteca", hrefLer = (id) => `/biblioteca/ler/${id}`, aoMover, aoTirar, aoEsquecer, aoDesligar, aoCorrigir, aoDestilar, aoAprovar }: Props) {
  const [corrige, setCorrige] = useState<{ id: string; texto: string; recado?: string; enviando?: boolean } | null>(null);
  const [origem, setOrigem] = useState<OrigemDaMemoria | null>(null);
  const grafo = useMemo(() => recortarPorOrigem(inteiro, origem), [inteiro, origem]);
  const quantas = useMemo(() => ({ conversa: inteiro.neuronios.filter((n) => n.origem === "conversa").length, estudo: inteiro.neuronios.filter((n) => n.origem === "estudo").length }), [inteiro]);
  // "Esquecer" pede um segundo toque (não dá para desfazer pela tela)
  const [confirma, setConfirma] = useState<string | null>(null);
  // a tela nasce limpa (pedido do dono): só o cérebro e a estante. A legenda, os filtros, os nomes dos assuntos e as
  // ações sobre a memória aparecem com "Ver detalhes"
  const [detalhes, setDetalhes] = useState(false);
  const [escolha, setEscolha] = useState<Escolha>(null);
  const [filtro, setFiltro] = useState<Sustento | null>(null);
  const livroPorId = useMemo(() => new Map(livros.map((l) => [l.id!, l])), [livros]);
  const neuronioPorId = useMemo(() => new Map(grafo.neuronios.map((n) => [n.id, n])), [grafo]);
  const livroDoGrafo = useMemo(() => new Map(grafo.livros.map((l) => [l.id, l])), [grafo]);
  const nomeDoLobo = useMemo(() => new Map(grafo.lobos.map((l) => [l.id, l.nome])), [grafo]);
  const apoios = useMemo(() => grafo.sinapses.flatMap((s) => (s.tipo === "apoio" ? [s] : [])), [grafo]);

  const neuronio = escolha?.tipo === "neuronio" ? neuronioPorId.get(escolha.id) : undefined;
  const idDoLivro = escolha?.tipo === "livro" ? escolha.id : undefined;
  const livro = idDoLivro ? livroPorId.get(idDoLivro) : undefined;
  const lombadinha = idDoLivro ? livroDoGrafo.get(idDoLivro) : undefined;
  const vazio = inteiro.neuronios.length === 0;

  return (
    <div style={{ color: T.tinta, maxWidth: 1240, margin: "0 auto", padding: "clamp(18px,4vw,40px) clamp(14px,3vw,28px) 80px" }}>
      <style dangerouslySetInnerHTML={{ __html: CSS_OBRAS }} />

      <header style={{ marginBottom: 18, display: "flex", flexWrap: "wrap", alignItems: "baseline", justifyContent: "space-between", gap: 12 }}>
        <h1 style={{ fontFamily: SERIFA, fontSize: "clamp(28px,5vw,44px)", fontWeight: 500, lineHeight: 1.05, margin: 0, letterSpacing: "-0.01em" }}>Memória</h1>
        <div style={{ display: "flex", flexWrap: "wrap", gap: 8, alignItems: "center" }}>
        <a href={hrefBiblioteca} style={{ border: `1px solid ${T.linha}`, borderRadius: 999, padding: "7px 14px", color: T.tinta, fontSize: 13, textDecoration: "none", background: "rgba(255,255,255,0.04)" }}>Biblioteca</a>
        {!vazio ? (
          <button type="button" aria-pressed={detalhes} onClick={() => setDetalhes((v) => !v)}
            style={{ background: detalhes ? "rgba(255,255,255,0.12)" : "rgba(255,255,255,0.04)", border: `1px solid ${T.linha}`, borderRadius: 999, padding: "7px 14px", color: T.tinta, fontSize: 13, cursor: "pointer" }}>
            {detalhes ? "Esconder detalhes" : "Ver detalhes"}
          </button>
        ) : null}
        </div>
        {!vazio ? (
          <div role="group" aria-label="De onde vem a memória" style={{ flexBasis: "100%", display: "flex", flexWrap: "wrap", gap: 6 }}>
            {([null, ...ORIGENS] as const).map((o) => {
              const ligado = origem === o, n = o ? quantas[o] : inteiro.neuronios.length;
              return (
                <button key={o ?? "tudo"} type="button" aria-pressed={ligado} onClick={() => { setOrigem(o); setEscolha(null); }}
                  style={{ padding: "6px 13px", borderRadius: 999, fontSize: 13, cursor: "pointer", color: ligado ? "#fff" : T.suave, background: ligado ? "rgba(255,255,255,0.14)" : "transparent", border: `1px solid ${ligado ? "rgba(255,255,255,0.32)" : T.linha}` }}>
                  {o ? NOME_ORIGEM[o] : "Tudo"} <span style={{ color: T.fraca, fontVariantNumeric: "tabular-nums" }}>{n}</span>
                </button>
              );
            })}
          </div>
        ) : null}
        {detalhes ? (
          <p style={{ margin: 0, flexBasis: "100%", fontSize: 13, color: T.fraca }}>
            <button type="button" data-baixar-memoria onClick={() => { const url = URL.createObjectURL(new Blob([memoriaEmMarkdown(inteiro)], { type: TIPO_MD })); const a = document.createElement("a"); a.href = url; a.download = nomeDoArquivoDaMemoria(); a.click(); setTimeout(() => URL.revokeObjectURL(url), 1000); }} style={ACAO_DISCRETA}>Baixar tudo em um arquivo (Markdown)</button>
            {" "}
            <button type="button" data-baixar-wiki onClick={() => { void baixarWiki(inteiro); }} style={ACAO_DISCRETA}>Baixar como wiki (zip)</button>
            {" "}Uma cópia para ler e guardar; sai com todas as memórias, de conversas e de estudos. A wiki traz uma página por assunto e uma por obra, ligadas entre si.
          </p>
        ) : null}
        {detalhes ? (
          <p style={{ margin: 0, flexBasis: "100%", maxWidth: 720, color: T.suave, fontSize: 15, lineHeight: 1.5 }}>
            Cada neurônio é uma coisa que os agentes da Zaeon guardaram de você, numa conversa ou num estudo. As lombadas embaixo são as obras em que essas memórias se apoiam; o fio mostra qual, e se alguém conferiu.
          </p>
        ) : null}
      </header>

      {vazio ? (
        <GlassPanel variant="shell" style={{ padding: "36px 28px", maxWidth: 560 }}>
          <p style={{ margin: 0, fontSize: 16 }}>Ainda não há nenhuma memória guardada.</p>
          <p style={{ margin: "8px 0 0", color: T.suave, fontSize: 14, lineHeight: 1.5 }}>Converse com a Aura, faça uma pesquisa ou gere um estudo. O que os agentes guardarem de você aparece aqui, com a obra em que cada memória se apoia.</p>
        </GlassPanel>
      ) : (
        <div className={`ob-grade${escolha || detalhes ? " ob-com-painel" : ""}`}>
          <GlassPanel variant="shell" style={{ minWidth: 0, padding: "14px 10px 10px", overflow: "hidden" }}>
            {detalhes ? <div role="group" aria-label="Mostrar só" style={{ display: "flex", flexWrap: "wrap", gap: 8, padding: "0 8px 8px" }}>
              {SUSTENTOS.map((s) => {
                const ligado = filtro === s;
                return (
                  <button key={s} type="button" aria-pressed={ligado} onClick={() => { setFiltro(ligado ? null : s); setEscolha(null); }}
                    style={{ display: "inline-flex", alignItems: "center", gap: 7, padding: "6px 11px", borderRadius: 999, fontSize: 12.5, cursor: "pointer", color: ligado ? "#fff" : T.suave,
                      background: ligado ? "rgba(255,255,255,0.14)" : "rgba(255,255,255,0.04)", border: `1px solid ${ligado ? "rgba(255,255,255,0.32)" : T.linha}` }}>
                    <Ponto cor={COR_SUSTENTO[s]} oco={s === "solta"} />
                    {ROTULO_SUSTENTO[s]}
                    <span style={{ color: T.fraca, fontVariantNumeric: "tabular-nums" }}>{grafo.contagem[s]}</span>
                  </button>
                );
              })}
            </div> : null}
            <CerebroDaMemoria grafo={grafo} escolha={escolha} aoEscolher={setEscolha} filtro={detalhes ? filtro : null} rotulos={detalhes} />
          </GlassPanel>

          {escolha || detalhes ? <GlassPanel variant="shell" aria-live="polite" style={{ padding: 20, minWidth: 0, position: "relative" }}>
            {escolha ? <button type="button" aria-label="Fechar" onClick={() => setEscolha(null)} style={{ position: "absolute", top: 10, right: 12, background: "none", border: 0, color: T.fraca, fontSize: 18, lineHeight: 1, cursor: "pointer", padding: 4 }}>×</button> : null}
            {detalhes && !escolha ? <Saude grafo={grafo} aoAbrir={(id) => setEscolha({ tipo: "neuronio", id })} aoDestilar={aoDestilar} aoAprovar={aoAprovar} /> : null}
            {detalhes && !escolha ? <CamadasDaMemoria grafo={grafo} aoAbrir={(id) => setEscolha({ tipo: "neuronio", id })} /> : null}
            {neuronio ? (
              <>
                <p style={{ margin: 0, display: "flex", alignItems: "center", gap: 8, fontSize: 12.5, color: COR_SUSTENTO[neuronio.sustento] }}>
                  <Ponto cor={COR_SUSTENTO[neuronio.sustento]} oco={neuronio.sustento === "solta"} /> {ROTULO_SUSTENTO[neuronio.sustento]}
                </p>
                {corrige?.id === neuronio.id ? (
                  <form onSubmit={async (ev) => { ev.preventDefault(); if (!aoCorrigir || corrige.enviando) return; setCorrige({ ...corrige, enviando: true, recado: undefined }); const recado = await aoCorrigir(neuronio.id, corrige.texto); if (recado) setCorrige({ ...corrige, enviando: false, recado }); else { setCorrige(null); setEscolha(null); } }} style={{ margin: "12px 0 0", display: "grid", gap: 8 }}>
                    <label style={{ display: "grid", gap: 6, fontSize: 12.5, color: T.fraca }}>
                      Como a memória deve ficar
                      <textarea value={corrige.texto} onChange={(ev) => setCorrige({ ...corrige, texto: ev.target.value })} rows={5} maxLength={4000}
                        style={{ width: "100%", boxSizing: "border-box", resize: "vertical", borderRadius: 12, border: `1px solid ${T.linha}`, background: "rgba(255,255,255,0.04)", color: T.tinta, padding: 10, font: "inherit", fontSize: 15, lineHeight: 1.5 }} />
                    </label>
                    {corrige.recado ? <p role="alert" style={{ margin: 0, fontSize: 12.5, color: COR_SUSTENTO.contestada }}>{corrige.recado}</p> : null}
                    <p style={{ margin: 0, display: "flex", gap: 12, alignItems: "center", fontSize: 12.5 }}>
                      <button type="submit" disabled={corrige.enviando} style={{ border: `1px solid ${T.linha}`, borderRadius: 999, background: "rgba(255,255,255,0.1)", color: T.tinta, padding: "6px 14px", fontSize: 13, cursor: "pointer" }}>{corrige.enviando ? "Guardando…" : "Guardar a correção"}</button>
                      <button type="button" onClick={() => setCorrige(null)} style={ACAO_DISCRETA}>Cancelar</button>
                    </p>
                    <p style={{ margin: 0, fontSize: 12, color: T.fraca }}>A versão antiga fica guardada como superada e a IA passa a usar esta.</p>
                  </form>
                ) : <p style={{ margin: "12px 0 0", fontSize: 16, lineHeight: 1.5 }}>{neuronio.texto}</p>}
                <p style={{ margin: "8px 0 0", fontSize: 12.5, color: T.fraca }}>Provas: {fraseDasProvas(provasDe(grafo, neuronio.id)).toLowerCase()}</p>
                <p style={{ margin: "8px 0 0", fontSize: 12.5, color: T.fraca, display: detalhes ? undefined : "none" }}>
                  {nomeDoLobo.get(neuronio.assunto) ?? "Conversas"}{neuronio.em ? `, ${new Date(neuronio.em).toLocaleDateString("pt-BR")}` : ""}{neuronio.aposentado ? ". Substituída por uma memória mais nova." : ""}
                </p>
                {neuronio.sustento === "solta" ? (
                  <p style={{ margin: "14px 0 0", fontSize: 13.5, color: T.suave, lineHeight: 1.5 }}>Esta memória não aponta para nenhuma obra. Veio da conversa, sem fonte.</p>
                ) : (
                  <ul style={{ listStyle: "none", margin: "16px 0 0", padding: 0, display: "grid", gap: 12 }}>
                    {apoios.filter((a) => a.de === neuronio.id).map((a, i) => {
                      const o = livroPorId.get(a.para), g = livroDoGrafo.get(a.para);
                      return (
                        <li key={i} style={{ borderLeft: `2px solid ${COR_SUSTENTO[a.estado]}`, paddingLeft: 12 }}>
                          {a.trecho ? <blockquote style={{ margin: 0, fontFamily: SERIFA, fontSize: 14.5, lineHeight: 1.5, color: "#ded9c9" }}>“{a.trecho}”</blockquote> : null}
                          <button type="button" onClick={() => setEscolha({ tipo: "livro", id: a.para })}
                            style={{ marginTop: a.trecho ? 6 : 0, padding: 0, background: "none", border: 0, color: T.tinta, textAlign: "left", cursor: "pointer", fontSize: 13.5, textDecoration: "underline", textDecorationColor: "rgba(255,255,255,.3)", textUnderlineOffset: 3 }}>
                            {o?.titulo ?? g?.titulo}
                          </button>
                          <p style={{ margin: "3px 0 0", fontSize: 12, color: T.fraca }}>{[o ? autoria(o) : g?.autoria, onde(a.localizador), ROTULO_SUSTENTO[a.estado]].filter(Boolean).join(" · ")}</p>
                          {aoDesligar && detalhes ? (
                            <button type="button" onClick={() => aoDesligar(neuronio.id, a.para)} style={{ ...ACAO_DISCRETA, marginTop: 4 }}>Não é desta obra</button>
                          ) : null}
                        </li>
                      );
                    })}
                  </ul>
                )}
                {aoEsquecer && detalhes ? (
                  <p style={{ margin: "18px 0 0", paddingTop: 12, borderTop: `1px solid ${T.linha}`, fontSize: 12.5, color: T.fraca, display: "flex", flexWrap: "wrap", gap: 10, alignItems: "center" }}>
                    {confirma === neuronio.id ? (
                      <>
                        <span>A IA deixa de usar esta memória. Não dá para desfazer por aqui.</span>
                        <button type="button" onClick={() => { aoEsquecer(neuronio.id); setConfirma(null); setEscolha(null); }} style={{ ...ACAO_DISCRETA, color: COR_SUSTENTO.contestada }}>Esquecer de vez</button>
                        <button type="button" onClick={() => setConfirma(null)} style={ACAO_DISCRETA}>Manter</button>
                      </>
                    ) : (
                      <>
                        {aoCorrigir && neuronio.origem === "conversa" && corrige?.id !== neuronio.id ? <button type="button" onClick={() => setCorrige({ id: neuronio.id, texto: neuronio.texto })} style={ACAO_DISCRETA}>Corrigir</button> : null}
                        <button type="button" onClick={() => setConfirma(neuronio.id)} style={ACAO_DISCRETA}>Esquecer esta memória</button>
                      </>
                    )}
                  </p>
                ) : null}
              </>
            ) : idDoLivro && (livro || lombadinha) ? (
              <>
                <h2 style={{ fontFamily: SERIFA, fontSize: 21, fontWeight: 500, lineHeight: 1.2, margin: 0 }}>{livro?.titulo ?? lombadinha!.titulo}</h2>
                <p style={{ margin: "6px 0 0", fontSize: 13, color: T.suave }}>{[livro ? autoria(livro) : lombadinha!.autoria, livro?.veiculo].filter(Boolean).join(" · ")}</p>
                <p style={{ margin: "10px 0 0", fontSize: 12.5, color: (livro?.estado ?? lombadinha!.estado) === "retratada" ? COR_SUSTENTO.contestada : (livro?.estado ?? lombadinha!.estado) === "identificada" ? COR_SUSTENTO.conferida : COR_SUSTENTO.citada }}>
                  {ESTADO_OBRA[livro?.estado ?? lombadinha!.estado]}{livro?.catalogos.length ? ` (${livro.catalogos.join(", ")})` : ""}
                </p>
                <div style={{ display: "flex", flexWrap: "wrap", gap: 10, margin: "14px 0 0", alignItems: "center" }}>
                  {/* com a estante viva, a leitura abre DENTRO da Zaeon (app/biblioteca/ler), já nos trechos da pessoa */}
                  {livro && aoMover ? (
                    <a href={hrefLer(livro.id!)} style={{ textDecoration: "none" }}>
                      <LiquidGlassButton tom="destaque" superficie="escura">Ler aqui</LiquidGlassButton>
                    </a>
                  ) : null}
                  {livro && enderecoDe(livro) ? (
                    <a href={enderecoDe(livro)} target="_blank" rel="noopener noreferrer" style={aoMover ? { ...ACAO_DISCRETA, fontSize: 12.5 } : { textDecoration: "none" }}>
                      {aoMover ? "Abrir na fonte" : <LiquidGlassButton tom="destaque" superficie="escura">{livro.lerUrl || livro.pdfUrl ? "Ler a obra" : "Abrir a obra"}</LiquidGlassButton>}
                    </a>
                  ) : null}
                  {livro && aoMover && detalhes ? (
                    <label style={{ fontSize: 12.5, color: T.suave, display: "inline-flex", alignItems: "center", gap: 6 }}>
                      Prateleira
                      <select value={livro.prateleira} onChange={(e) => aoMover(livro.id!, e.target.value as Prateleira)}
                        style={{ background: "rgba(255,255,255,0.06)", color: T.tinta, border: `1px solid ${T.linha}`, borderRadius: 8, padding: "6px 8px", fontSize: 12.5 }}>
                        {PRATELEIRAS.map((p) => <option key={p} value={p} style={{ color: "#111" }}>{NOME_PRATELEIRA[p]}</option>)}
                      </select>
                    </label>
                  ) : null}
                  {livro && aoTirar && detalhes ? (
                    <button type="button" onClick={() => { aoTirar(livro.id!); setEscolha(null); }} style={{ background: "none", border: 0, color: T.fraca, fontSize: 12.5, cursor: "pointer", textDecoration: "underline", textUnderlineOffset: 3 }}>Tirar da estante</button>
                  ) : null}
                </div>
                {(() => {
                  const dela = apoios.filter((a) => a.para === idDoLivro);
                  if (!dela.length) return <p style={{ margin: "16px 0 0", fontSize: 13.5, color: T.suave }}>Nenhuma memória sua se apoia nesta obra ainda.</p>;
                  return (
                    <>
                      <h3 style={{ margin: "18px 0 8px", fontSize: 12.5, fontWeight: 500, color: T.suave }}>{dela.length === 1 ? "A memória que se apoia aqui" : `As ${dela.length} memórias que se apoiam aqui`}</h3>
                      <ul style={{ listStyle: "none", margin: 0, padding: 0, display: "grid", gap: 8, maxHeight: 300, overflowY: "auto" }}>
                        {dela.map((a, i) => (
                          <li key={i}>
                            <button type="button" onClick={() => setEscolha({ tipo: "neuronio", id: a.de })}
                              style={{ display: "flex", gap: 9, alignItems: "baseline", width: "100%", textAlign: "left", background: "rgba(255,255,255,0.04)", border: `1px solid ${T.linha}`, borderRadius: 10, padding: "9px 11px", color: T.tinta, fontSize: 13.5, lineHeight: 1.4, cursor: "pointer" }}>
                              <Ponto cor={COR_SUSTENTO[a.estado]} />
                              <span>{neuronioPorId.get(a.de)?.texto}{onde(a.localizador) ? <span style={{ color: T.fraca }}> ({onde(a.localizador)})</span> : null}</span>
                            </button>
                          </li>
                        ))}
                      </ul>
                    </>
                  );
                })()}
              </>
            ) : (
              <>
                <p style={{ margin: 0, fontSize: 15, lineHeight: 1.5 }}>Toque num ponto para ver a memória e o trecho da obra. Toque num livro para ver o que ele sustenta.</p>
                <dl style={{ margin: "16px 0 0", display: "grid", gap: 10, fontSize: 13, color: T.suave, lineHeight: 1.45 }}>
                  {([["conferida", "O trecho foi achado, letra por letra, no texto da obra, ou o Conselho comprovou pela fonte."], ["citada", "A obra foi apontada, mas ninguém abriu para conferir o trecho."], ["contestada", "Alguém conferiu e a obra não diz isso."], ["solta", "Veio da conversa, sem nenhuma fonte."]] as [Sustento, string][]).map(([s, texto]) => (
                    <div key={s} style={{ display: "flex", gap: 9, alignItems: "baseline" }}>
                      <Ponto cor={COR_SUSTENTO[s]} oco={s === "solta"} />
                      <div><dt style={{ color: T.tinta, display: "inline" }}>{ROTULO_SUSTENTO[s]}. </dt><dd style={{ margin: 0, display: "inline" }}>{texto}</dd></div>
                    </div>
                  ))}
                </dl>
              </>
            )}
          </GlassPanel> : null}
        </div>
      )}

    </div>
  );
}
