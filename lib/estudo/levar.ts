/**
 * LEVAR O ESTUDO PARA FORA e MEDIR COMO FOI (PURO).
 *   • banco de perguntas: todas as perguntas do estudo, por fase e lição;
 *   • cartões para o Anki: um arquivo de texto que o Anki importa (frente, verso, etiquetas);
 *   • agenda de revisão: quando rever cada lição feita, mais cedo onde houve erro, num arquivo de calendário (.ics);
 *   • diagnóstico: poucas perguntas espalhadas pelo estudo, com a confiança de quem responde, para dizer por onde começar;
 *   • nota da lição: o que os números da própria pessoa dizem sobre a lição (não é opinião de modelo);
 *   • o estudo inteiro em Markdown, para ler fora daqui.
 */
import { passosDaLicao, separarPalco, type Pergunta } from "./passos";
import { chaveDaPergunta, type LicaoNoResumo, type ResultadoLicao } from "./resultado";
import type { Arquivo, NoEstudo } from "./tipos";

export type PerguntaDoBanco = { licaoId: string; numero: string; licao: string; fase: string; q: Pergunta; /** como em ResultadoLicao.resp; undefined = não respondida */ erros?: number };
export function bancoDePerguntas(arvore: readonly NoEstudo[], arquivosDa: (id: string) => readonly Arquivo[], resultados: Readonly<Record<string, ResultadoLicao>> = {}): PerguntaDoBanco[] {
  const out: PerguntaDoBanco[] = [];
  arvore.forEach((m, i) => { if (m.tipo !== "modulo") return; m.filhos.forEach((l, j) => {
    if (l.tipo !== "licao") return;
    const arqs = arquivosDa(l.id);
    for (const c of separarPalco(passosDaLicao(arqs), arqs).cards) if (c.tipo === "pergunta") { const erros = resultados[l.id]?.resp[chaveDaPergunta(c.q.pergunta)]; out.push({ licaoId: l.id, numero: `${i + 1}.${j + 1}`, licao: l.titulo, fase: m.titulo, q: c.q, ...(erros === undefined ? {} : { erros }) }); }
  }); });
  return out;
}
/** só as que a pessoa errou ou ainda não acertou: o que vale rever */
export const paraRever = (b: readonly PerguntaDoBanco[]): PerguntaDoBanco[] => b.filter((p) => p.erros !== undefined && p.erros !== 0);

const campo = (t: string): string => t.replace(/[\t\r\n]+/g, " ").replace(/\s+/g, " ").trim();
const etiqueta = (t: string): string => t.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-+|-+$/g, "").slice(0, 40) || "estudo";
/** o texto que o Anki importa em Arquivo › Importar: frente, verso e etiquetas, separados por tab */
export function cartoesAnki(titulo: string, b: readonly PerguntaDoBanco[]): string {
  return ["#separator:tab", "#html:false", "#tags column:3", ...b.filter((p) => p.q.opcoes[p.q.certa]).map((p) => [campo(p.q.pergunta), campo(`${p.q.opcoes[p.q.certa]}${p.q.porque ? `. ${p.q.porque}` : ""}`), `${etiqueta(titulo)} ${etiqueta(p.licao)}`].join("\t")), ""].join("\n");
}

export const INTERVALOS = { firme: [2, 7, 16, 35], fragil: [1, 3, 7, 16] } as const;
export type Revisao = { licaoId: string; titulo: string; dia: string; vez: number; fragil: boolean };
const diaDe = (ms: number): string => new Date(ms).toISOString().slice(0, 10);
/** as revisões de cada lição FEITA, a partir do dia em que a agenda é montada; lição com erro volta mais cedo */
export function agendaDeRevisao(licoes: readonly Pick<LicaoNoResumo, "id" | "titulo" | "feita" | "perguntas">[], hoje: number): Revisao[] {
  return licoes.filter((l) => l.feita).flatMap((l) => {
    const fragil = l.perguntas.some((p) => p.erros !== undefined && p.erros !== 0);
    return INTERVALOS[fragil ? "fragil" : "firme"].map((d, k) => ({ licaoId: l.id, titulo: l.titulo, dia: diaDe(hoje + d * 86_400_000), vez: k + 1, fragil }));
  }).sort((a, b) => a.dia.localeCompare(b.dia) || a.titulo.localeCompare(b.titulo));
}
const ics = (t: string): string => t.replace(/\\/g, "\\\\").replace(/[;,]/g, "\\$&").replace(/\r?\n/g, "\\n");
/** arquivo de calendário com um compromisso de dia inteiro por revisão */
export function agendaEmIcs(estudo: string, rs: readonly Revisao[], feitoEm: number): string {
  const carimbo = `${new Date(feitoEm).toISOString().replace(/[-:]/g, "").slice(0, 15)}Z`, prox = (d: string) => diaDe(Date.parse(`${d}T00:00:00Z`) + 86_400_000).replace(/-/g, "");
  return ["BEGIN:VCALENDAR", "VERSION:2.0", "PRODID:-//Zaeon//Revisao de estudo//PT", "CALSCALE:GREGORIAN",
    ...rs.flatMap((r) => ["BEGIN:VEVENT", `UID:${r.licaoId.replace(/[^\w-]/g, "")}-${r.vez}-${r.dia}@zaeon`, `DTSTAMP:${carimbo}`, `DTSTART;VALUE=DATE:${r.dia.replace(/-/g, "")}`, `DTEND;VALUE=DATE:${prox(r.dia)}`, `SUMMARY:${ics(`Rever: ${r.titulo}`)}`, `DESCRIPTION:${ics(`${estudo}. Revisão ${r.vez} de 4.`)}`, "END:VEVENT"]),
    "END:VCALENDAR", ""].join("\r\n");
}

/** até `n` perguntas, uma por lição, espalhadas do começo ao fim do estudo */
export function perguntasDoDiagnostico(b: readonly PerguntaDoBanco[], n = 5): PerguntaDoBanco[] {
  const porLicao: PerguntaDoBanco[] = [];
  for (const p of b) if (!porLicao.some((x) => x.licaoId === p.licaoId)) porLicao.push(p);
  if (porLicao.length <= n) return porLicao;
  return Array.from({ length: n }, (_, k) => porLicao[Math.round((k * (porLicao.length - 1)) / (n - 1))]);
}
export type RespostaDiagnostico = { licaoId: string; acertou: boolean; /** 1 chutei, 2 acho que sei, 3 tenho certeza */ confianca: 1 | 2 | 3 };
export type Diagnostico = { comecarEm: string | null; firmes: string[]; frageis: string[]; enganos: string[]; frase: string };
/**
 * firme = acertou com confiança 2 ou 3; frágil = acertou no chute ou errou sem certeza; engano = errou com certeza
 * (o mais importante de consertar). Começa na primeira lição, na ordem do estudo, que não está firme.
 */
export function lerDiagnostico(ordem: readonly { id: string; titulo: string }[], rs: readonly RespostaDiagnostico[]): Diagnostico {
  const por = new Map(rs.map((r) => [r.licaoId, r]));
  const firmes: string[] = [], frageis: string[] = [], enganos: string[] = [];
  for (const r of rs) (r.acertou && r.confianca >= 2 ? firmes : !r.acertou && r.confianca === 3 ? enganos : frageis).push(r.licaoId);
  const fraca = ordem.find((l) => { const r = por.get(l.id); return r && !(r.acertou && r.confianca >= 2); });
  // todas as testadas firmes: começa na primeira lição que o diagnóstico não cobriu depois da última firme
  const ultimaFirme = Math.max(-1, ...firmes.map((id) => ordem.findIndex((l) => l.id === id)));
  const alvo = fraca ?? (rs.length ? ordem[ultimaFirme + 1] : ordem[0]) ?? null;
  const frase = !rs.length ? "Sem respostas: comece pela primeira lição." : !alvo ? "Você mostrou firmeza em tudo o que foi perguntado. Vale ir direto às últimas lições." : enganos.includes(alvo.id) ? `Comece por “${alvo.titulo}”: você respondeu com certeza e a resposta era outra.` : fraca ? `Comece por “${alvo.titulo}”: é a primeira que ainda não está firme.` : `O começo está firme. Siga a partir de “${alvo.titulo}”.`;
  return { comecarEm: alvo?.id ?? null, firmes, frageis, enganos, frase };
}

export type NotaDaLicao = { acerto: number | null; ritmo: number | null; ate: number; nota: number | null; leitura: string };
/**
 * acerto = perguntas acertadas de primeira (0 a 100); ritmo = tempo previsto sobre o tempo gasto (100 = no previsto ou
 * mais rápido); ate = quanto da lição foi visto. A nota junta os três com peso maior no acerto. Sem pergunta respondida
 * não há nota: não se inventa.
 */
export function notaDaLicao(l: Pick<LicaoNoResumo, "vistos" | "total" | "seg" | "perguntas">, minutosPrevistos: number): NotaDaLicao {
  const resp = l.perguntas.filter((p) => p.erros !== undefined);
  const acerto = resp.length ? Math.round((resp.filter((p) => p.erros === 0).length / resp.length) * 100) : null;
  const ritmo = l.seg > 0 && minutosPrevistos > 0 ? Math.min(100, Math.round(((minutosPrevistos * 60) / l.seg) * 100)) : null;
  const ate = l.total ? Math.round((Math.min(l.vistos, l.total) / l.total) * 100) : 0;
  const nota = acerto === null ? null : Math.round(acerto * 0.6 + (ritmo ?? 100) * 0.15 + ate * 0.25);
  const leitura = acerto === null ? "Ainda sem perguntas respondidas." : acerto < 50 ? "A maioria das perguntas pediu mais de uma tentativa: a explicação não chegou." : ritmo !== null && ritmo < 50 ? "Os acertos vieram, mas a lição levou mais que o dobro do previsto." : ate < 100 ? "Foi bem no que viu, mas a lição não foi até o fim." : "A lição cumpriu o papel.";
  return { acerto, ritmo, ate, nota, leitura };
}

/** o estudo inteiro num Markdown: fases, lições, o texto de cada uma e as perguntas com a resposta */
export function estudoEmMarkdown(titulo: string, arvore: readonly NoEstudo[], arquivosDa: (id: string) => readonly Arquivo[]): string {
  const out = [`# ${titulo}`, ""];
  arvore.forEach((m, i) => { if (m.tipo !== "modulo") return; out.push(`## ${i + 1}. ${m.titulo}`, ""); m.filhos.forEach((l, j) => {
    if (l.tipo !== "licao") return;
    out.push(`### ${i + 1}.${j + 1} ${l.titulo}`, "");
    const arqs = arquivosDa(l.id);
    for (const c of separarPalco(passosDaLicao(arqs), arqs).cards) {
      if (c.tipo === "texto") out.push(...(c.titulo ? [`#### ${c.titulo}`, ""] : []), c.md.trim(), "");
      else if (c.tipo === "pergunta") out.push(`**Pergunta:** ${c.q.pergunta}`, "", ...c.q.opcoes.map((o, k) => `${k === c.q.certa ? "- [x]" : "- [ ]"} ${o}`), ...(c.q.porque ? ["", `*${c.q.porque}*`] : []), "");
    }
  }); });
  return out.join("\n").replace(/\n{3,}/g, "\n\n");
}
