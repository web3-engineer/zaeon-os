"use client";
/**
 * Dois blocos fechados no fim do Resumo (lib/estudo/levar):
 *  • "Por onde começar": poucas perguntas espalhadas pelo estudo, com a confiança de quem responde, e a lição indicada;
 *  • "Levar e rever": como foi cada lição aberta, e os arquivos para baixar (cartões do Anki, agenda de revisão, o estudo).
 */
import { useMemo, useState } from "react";
import { agendaDeRevisao, agendaEmIcs, bancoDePerguntas, cartoesAnki, estudoEmMarkdown, lerDiagnostico, notaDaLicao, perguntasDoDiagnostico, type RespostaDiagnostico } from "@/lib/estudo/levar";
import { minutosDaLicao, type ResultadoLicao, type ResumoDoEstudo } from "@/lib/estudo/resultado";
import { passosDaLicao, separarPalco } from "@/lib/estudo/passos";
import { nomeDoArquivo } from "@/lib/docs/exportarMd";
import type { Arquivo, NoEstudo } from "@/lib/estudo/tipos";
import ChatMarkdown from "@/components/study/ChatMarkdown";
import { markdownEmPagina } from "@/lib/docs/exportarHtml";
import { posterLatex } from "@/lib/docs/poster";
import { C } from "../estilo";
import BancoDePerguntas from "./BancoDePerguntas";
import HorarioDeEstudo from "./HorarioDeEstudo";
import DiarioDeEstudo from "./DiarioDeEstudo";
import { infograficoDoEstudo } from "@/lib/estudo/infografico";
import { arquivosDoPacote, nomeDoPacote, pacoteZip, slidesParaOPacote } from "@/lib/estudo/pacote";

function baixar(nome: string, texto: string, tipo: string) {
  const url = URL.createObjectURL(new Blob([texto], { type: tipo }));
  const a = document.createElement("a"); a.href = url; a.download = nome; a.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}
const BT = "z-foco z-alvo rounded-full border px-4 py-2 text-[14px] font-semibold disabled:opacity-50";
const CONFIANCA = [[1, "Chutei"], [2, "Acho que sei"], [3, "Tenho certeza"]] as const;

export default function LevarERever({ titulo, arvore, resumo, resultados, arquivosDa, onEstudar }: {
  titulo: string; arvore: readonly NoEstudo[]; resumo: ResumoDoEstudo; resultados: Readonly<Record<string, ResultadoLicao>>;
  arquivosDa: (licaoId: string) => readonly Arquivo[]; onEstudar?: (licaoId: string) => void;
}) {
  const banco = useMemo(() => bancoDePerguntas(arvore, arquivosDa, resultados), [arvore, arquivosDa, resultados]);
  const licoes = useMemo(() => resumo.fases.flatMap((f) => f.licoes), [resumo]);
  const feitas = licoes.filter((l) => l.feita);
  const abertas = licoes.filter((l) => l.aberta);
  const borda = { borderColor: C.fio, background: C.folha };
  const [pacote, setPacote] = useState<"" | "montando" | "falhou">("");
  const baixarTudo = async () => {
    setPacote("montando");
    try {
      const agora = Date.now(), data = new Date(agora).toLocaleDateString("pt-BR");
      const blob = await pacoteZip(arquivosDoPacote({ titulo, arvore, resumo, resultados, arquivosDa, agora, data, slides: await slidesParaOPacote(titulo, resumo, agora, data) }), agora);
      const url = URL.createObjectURL(blob), a = document.createElement("a"); a.href = url; a.download = nomeDoPacote(titulo); a.click();
      setTimeout(() => URL.revokeObjectURL(url), 1000); setPacote("");
    } catch { setPacote("falhou"); }
  };
  const [slides, setSlides] = useState<"" | "montando" | "falhou">("");
  const baixarSlides = async () => {
    setSlides("montando");
    try {
      const agora = Date.now(), { slidesDoEstudo, pptxBlob, nomeDosSlides } = await import("@/lib/estudo/slides");
      const blob = await pptxBlob(slidesDoEstudo(titulo, resumo, { data: new Date(agora).toLocaleDateString("pt-BR") }), agora, { titulo });
      const url = URL.createObjectURL(blob), a = document.createElement("a"); a.href = url; a.download = nomeDosSlides(titulo); a.click();
      setTimeout(() => URL.revokeObjectURL(url), 1000); setSlides("");
    } catch { setSlides("falhou"); }
  };
  if (!banco.length && !licoes.length) return null;
  return (
    <div className="mt-12 space-y-3">
      {banco.length >= 2 && <Diagnostico banco={banco} licoes={licoes} onEstudar={onEstudar} />}
      <details className="rounded-2xl border px-5 py-4" style={borda}>
        <summary className="z-foco cursor-pointer text-[16px] font-bold">Levar e rever</summary>
        {abertas.length > 0 && (
          <section className="mt-4" aria-label="Como foi cada lição">
            <h4 className="text-[14px] font-semibold" style={{ color: C.suave }}>Como foi cada lição</h4>
            <ul className="mt-2 space-y-2">
              {abertas.map((l) => {
                const arqs = arquivosDa(l.id), p = passosDaLicao(arqs), n = notaDaLicao(l, minutosDaLicao(p, separarPalco(p, arqs).visuais.length));
                return <li key={l.id} className="text-[14.5px] leading-snug"><span className="font-semibold">{l.numero} {l.titulo}</span>{n.nota === null ? "" : `: nota ${n.nota} de 100`}. <span style={{ color: C.suave }}>{n.leitura}</span></li>;
              })}
            </ul>
            <p className="mt-2 text-[13px]" style={{ color: C.suave }}>A nota vem dos seus números: acertos de primeira, tempo gasto contra o previsto e quanto da lição você viu.</p>
          </section>
        )}
        <div className="mt-5 flex flex-wrap gap-2.5">
          <button type="button" className={BT} style={{ ...borda, borderColor: C.tinta }} disabled={pacote === "montando"} title="O estudo, a página, os slides, o infográfico, os cartões e a agenda num arquivo só" onClick={() => void baixarTudo()}>{pacote === "montando" ? "Montando o pacote" : "Baixar tudo (ZIP)"}</button>
          <button type="button" className={BT} style={borda} disabled={!banco.length} onClick={() => baixar(nomeDoArquivo(`${titulo} cartoes`, "txt"), cartoesAnki(titulo, banco), "text/plain")}>Baixar os cartões para o Anki</button>
          <button type="button" className={BT} style={borda} disabled={!feitas.length} onClick={() => baixar(nomeDoArquivo(`${titulo} revisao`, "ics"), agendaEmIcs(titulo, agendaDeRevisao(licoes, Date.now()), Date.now()), "text/calendar")}>Baixar a agenda de revisão</button>
          <button type="button" className={BT} style={borda} onClick={() => baixar(nomeDoArquivo(titulo, "md"), estudoEmMarkdown(titulo, arvore, arquivosDa), "text/markdown")}>Baixar o estudo</button>
          <button type="button" className={BT} style={borda} title="Um arquivo só, que abre em qualquer navegador e imprime bem" onClick={() => baixar(nomeDoArquivo(titulo, "html"), markdownEmPagina(titulo, estudoEmMarkdown(titulo, arvore, arquivosDa).replace(/^#\s+.*\n+/, ""), { nota: "Estudo feito na Zaeon. Esta página é uma cópia: não muda mais e não precisa de conta para abrir." }), "text/html")}>Baixar como página</button>
          <button type="button" className={BT} style={borda} title="Uma folha com o que o estudo cobre e como você foi" onClick={() => baixar(nomeDoArquivo(`${titulo} infografico`, "svg"), infograficoDoEstudo(titulo, resumo, { data: new Date().toLocaleDateString("pt-BR") }), "image/svg+xml")}>Baixar o infográfico</button>
          <button type="button" className={BT} style={borda} disabled={slides === "montando"} title="Uma apresentação com um slide por lição, para abrir no PowerPoint, no Keynote ou no Google Slides" onClick={() => void baixarSlides()}>{slides === "montando" ? "Montando os slides" : "Baixar os slides (PPTX)"}</button>
          <button type="button" className={BT} style={borda} onClick={() => baixar(nomeDoArquivo(`${titulo} poster`, "tex"), posterLatex(estudoEmMarkdown(titulo, arvore, arquivosDa), { titulo }), "application/x-tex")}>Baixar o pôster (LaTeX)</button>
        </div>
        {slides === "falhou" && <p role="alert" className="mt-2 text-[13px]" style={{ color: C.suave }}>Não consegui montar os slides. O estudo em texto e a página seguem nos botões acima.</p>}
        {pacote === "falhou" && <p role="alert" className="mt-2 text-[13px]" style={{ color: C.suave }}>Não consegui montar o pacote. Os arquivos podem ser baixados um a um nos botões acima.</p>}
        <BancoDePerguntas titulo={titulo} banco={banco} />
        <HorarioDeEstudo titulo={titulo} />
        <DiarioDeEstudo titulo={titulo} resumo={resumo} />
        <p className="mt-3 text-[13px] leading-relaxed" style={{ color: C.suave }}>
          {banco.length} {banco.length === 1 ? "pergunta vira cartão" : "perguntas viram cartões"}: no Anki, use Arquivo e depois Importar.{" "}
          {feitas.length ? `A agenda marca 4 revisões para cada uma das ${feitas.length} ${feitas.length === 1 ? "lição feita" : "lições feitas"}, mais cedo onde houve erro.` : "A agenda de revisão aparece depois da primeira lição feita."}
        </p>
      </details>
    </div>
  );
}

function Diagnostico({ banco, licoes, onEstudar }: { banco: ReturnType<typeof bancoDePerguntas>; licoes: { id: string; titulo: string }[]; onEstudar?: (id: string) => void }) {
  const perguntas = useMemo(() => perguntasDoDiagnostico(banco, 5), [banco]);
  const [marcada, setMarcada] = useState<Record<string, number>>({});
  const [confianca, setConfianca] = useState<Record<string, 1 | 2 | 3>>({});
  const [pronto, setPronto] = useState(false);
  const completo = perguntas.every((p) => marcada[p.licaoId] !== undefined && confianca[p.licaoId]);
  const d = pronto ? lerDiagnostico(licoes, perguntas.map((p): RespostaDiagnostico => ({ licaoId: p.licaoId, acertou: marcada[p.licaoId] === p.q.certa, confianca: confianca[p.licaoId] }))) : null;
  const borda = { borderColor: C.fio, background: C.folha };
  return (
    <details className="rounded-2xl border px-5 py-4" style={borda}>
      <summary className="z-foco cursor-pointer text-[16px] font-bold">Por onde começar</summary>
      <p className="mt-2 text-[14px]" style={{ color: C.suave }}>{perguntas.length} perguntas rápidas. Diga também o quanto você tem certeza: errar com certeza mostra o que mais vale rever.</p>
      <ol className="mt-4 space-y-5">
        {perguntas.map((p, i) => (
          <li key={p.licaoId}>
            <fieldset disabled={pronto}>
              <legend className="flex gap-1.5 text-[15px] font-semibold leading-snug"><span>{i + 1}.</span><ChatMarkdown text={p.q.pergunta} /></legend>
              <div className="mt-2 space-y-1.5">
                {p.q.opcoes.map((o, k) => (
                  <label key={k} className="flex items-start gap-2 text-[14.5px] leading-snug">
                    <input type="radio" className="mt-1" name={`diag-${p.licaoId}`} checked={marcada[p.licaoId] === k} onChange={() => setMarcada((m) => ({ ...m, [p.licaoId]: k }))} />
                    <span className="flex flex-wrap gap-x-1.5"><ChatMarkdown text={o} />{pronto && k === p.q.certa ? <strong style={{ color: C.verde }}> (certa)</strong> : null}</span>
                  </label>
                ))}
              </div>
              <div className="mt-2 flex flex-wrap gap-x-4 gap-y-1 text-[13.5px]" style={{ color: C.suave }}>
                {CONFIANCA.map(([v, nome]) => (
                  <label key={v} className="flex items-center gap-1.5"><input type="radio" name={`conf-${p.licaoId}`} checked={confianca[p.licaoId] === v} onChange={() => setConfianca((c) => ({ ...c, [p.licaoId]: v }))} />{nome}</label>
                ))}
              </div>
            </fieldset>
          </li>
        ))}
      </ol>
      {d ? (
        <div className="mt-5" role="status">
          <p className="text-[15.5px] font-semibold leading-snug">{d.frase}</p>
          <div className="mt-3 flex flex-wrap gap-2.5">
            {d.comecarEm && onEstudar ? <button type="button" className={BT} style={borda} onClick={() => onEstudar(d.comecarEm!)}>Abrir essa lição</button> : null}
            <button type="button" className={BT} style={borda} onClick={() => { setPronto(false); setMarcada({}); setConfianca({}); }}>Refazer</button>
          </div>
        </div>
      ) : (
        <button type="button" className={`${BT} mt-5`} style={borda} disabled={!completo} onClick={() => setPronto(true)}>Ver por onde começar</button>
      )}
    </details>
  );
}
