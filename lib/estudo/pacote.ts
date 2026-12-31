/** PACOTE DO ESTUDO: tudo o que o Resumo deixa baixar, num ZIP só. `arquivosDoPacote` é pura (decide o que entra e escreve o
 *  LEIA-ME); `pacoteZip` fecha o ZIP (jszip, carregado só na hora). Arquivo que não se aplica (agenda sem lição feita, cartões
 *  sem pergunta) fica de fora e o LEIA-ME não o cita. */
import { agendaDeRevisao, agendaEmIcs, bancoDePerguntas, cartoesAnki, estudoEmMarkdown } from "./levar";
import { infograficoDoEstudo } from "./infografico";
import { pptxBytes, slidesDoEstudo } from "./slides";
import type { ResultadoLicao, ResumoDoEstudo } from "./resultado";
import type { Arquivo, NoEstudo } from "./tipos";
import { markdownEmPagina } from "@/lib/docs/exportarHtml";
import { nomeDoArquivo } from "@/lib/docs/exportarMd";

/** `bytes` é para o arquivo que não é texto (os slides); `texto` fica vazio nesse caso */
export type ArquivoDoPacote = { nome: string; texto: string; para: string; bytes?: Uint8Array };
export function arquivosDoPacote(d: {
  titulo: string; arvore: readonly NoEstudo[]; resumo: ResumoDoEstudo; resultados: Readonly<Record<string, ResultadoLicao>>;
  arquivosDa: (licaoId: string) => readonly Arquivo[]; agora: number; data: string;
  /** os slides já fechados (ver `slidesParaOPacote`); sem eles o pacote sai só com os arquivos de texto */
  slides?: Uint8Array;
}): ArquivoDoPacote[] {
  const md = estudoEmMarkdown(d.titulo, d.arvore, d.arquivosDa), banco = bancoDePerguntas(d.arvore, d.arquivosDa, d.resultados);
  const licoes = d.resumo.fases.flatMap((f) => f.licoes);
  const out: ArquivoDoPacote[] = [
    { nome: "estudo.md", texto: md, para: "o estudo inteiro em texto simples (Markdown), para editar ou guardar" },
    { nome: "estudo.html", texto: markdownEmPagina(d.titulo, md.replace(/^#\s+.*\n+/, ""), { nota: "Estudo feito na Zaeon. Esta página é uma cópia: não muda mais e não precisa de conta para abrir." }), para: "o mesmo estudo como página: abra no navegador ou imprima" },
    { nome: "infografico.svg", texto: infograficoDoEstudo(d.titulo, d.resumo, { data: d.data }), para: "uma folha com o que o estudo cobre e como você foi" },
  ];
  if (banco.length) out.push({ nome: "cartoes-anki.txt", texto: cartoesAnki(d.titulo, banco), para: `${banco.length} ${banco.length === 1 ? "pergunta" : "perguntas"} em cartões: no Anki, use Arquivo e depois Importar` });
  if (licoes.some((l) => l.feita)) out.push({ nome: "revisao.ics", texto: agendaEmIcs(d.titulo, agendaDeRevisao(licoes, d.agora), d.agora), para: "as datas de revisão das lições feitas: abra no seu calendário" });
  if (d.slides?.length) out.push({ nome: "slides.pptx", texto: "", bytes: d.slides, para: "o estudo em apresentação: abra no PowerPoint, no Keynote ou no Google Slides" });
  const leia = [`${d.titulo}`, "", `Pacote baixado da Zaeon em ${d.data}. O que há aqui:`, "", ...out.map((a) => `- ${a.nome}: ${a.para}.`), "", "Nenhum arquivo precisa de conta nem de internet para abrir."].join("\n");
  return [{ nome: "LEIA-ME.txt", texto: leia, para: "esta lista" }, ...out];
}

/** os slides do estudo, prontos para entrar no pacote; se a montagem falhar o pacote segue sem eles */
export async function slidesParaOPacote(titulo: string, resumo: ResumoDoEstudo, agora: number, data: string): Promise<Uint8Array | undefined> {
  try { return await pptxBytes(slidesDoEstudo(titulo, resumo, { data }), agora, { titulo }); } catch { return undefined; }
}
export const nomeDoPacote = (titulo: string): string => nomeDoArquivo(`${titulo} pacote`, "zip");
/** fecha o ZIP; a data dos arquivos é a do pedido, para o mesmo pacote sair igual quando nada mudou */
export async function pacoteBytes(arquivos: readonly ArquivoDoPacote[], agora: number): Promise<Uint8Array> {
  const JSZip = (await import("jszip")).default, zip = new JSZip(), date = new Date(agora);
  for (const a of arquivos) zip.file(a.nome, a.bytes ?? a.texto, { date });
  return zip.generateAsync({ type: "uint8array", compression: "DEFLATE" });
}
export async function pacoteZip(arquivos: readonly ArquivoDoPacote[], agora: number): Promise<Blob> {
  const b = await pacoteBytes(arquivos, agora);
  return new Blob([b.buffer.slice(b.byteOffset, b.byteOffset + b.byteLength) as ArrayBuffer], { type: "application/zip" });
}
