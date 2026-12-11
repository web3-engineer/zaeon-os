/**
 * lib/conselho/acompanhar/ferramentas.ts — o que o PADRINHO pode fazer ao responder no fio (§6.E). Lista FECHADA.
 * L1: nenhuma ferramenta entrega prova, pega/larga tarefa, marca lição ou escreve arquivo do estudo — não existe aqui
 * código que toque em EstudoTarefa, progresso ou EstudoArquivo (T-FIO-6 confere a lista por igualdade e a fonte).
 */
import { passoConcreto } from "@/lib/reuniao/registro";
import type { MemoriaConselho } from "../memoria";

export const FERRAMENTAS = ["explicar", "proximo_passo", "lembrar", "levar_ao_conselho", "silenciar"] as const;
export type Ferramenta = (typeof FERRAMENTAS)[number];
export const ehFerramenta = (v: unknown): v is Ferramenta => typeof v === "string" && (FERRAMENTAS as readonly string[]).includes(v);

type Obj = Record<string, any>;
export type LembreteDoFio = { texto: string; minutos: number; dias: number[]; data: string | null };
export type DepsFerramentas = {
  db: {
    conselhoPadrinho: { updateMany(a: { where: Obj; data: Obj }): Promise<{ count: number }> };
    zaeonLembrete?: { createMany(a: { data: Obj[] }): Promise<unknown> };
  };
  memoria?: Pick<MemoriaConselho, "anotarContato"> & { anotarPendencia?(a: { estudoId: string; pessoaId: string; texto: string }): Promise<void> };
  /** o parser de lib/whatsapp/zaeon/lembretes (1 chamada barata); devolve [] quando não entende */
  lembretes?(texto: string, userId: string, agora: number): Promise<LembreteDoFio[]>;
  descreverLembrete?(l: LembreteDoFio): string;
};
export type Pedido = { ferramenta: Ferramenta; passo?: string; travou?: string };
export type Alvo = { estudoId: string; userId: string; agentKey: string; mensagem: string; agora: number };

export const SILENCIADO = "Combinado: não mando mais recados sobre este estudo. Se quiser voltar, é só me chamar por aqui.";

/** a pessoa pediu para parar SÓ este estudo (o "PARE" sozinho é do WhatsApp inteiro e nem chega aqui) */
export const pedeSilencio = (t: string): boolean =>
  /\b(par[ae]r?|parem|chega|n[aã]o (me )?(mand[ea]|escrev[ae]|avis[ea]))\b.{0,40}\b(d?es[st]e estudo|sobre (isso|o estudo)|recados?|mensagens? d(o|esse|este) estudo)\b/i.test(t) || /\bsilenci(ar|a|e)\b/i.test(t);

/** a pessoa pediu um lembrete com as palavras dela (o parser decide se há dia/hora; sem isso, nada é criado) */
export const pedeLembrete = (t: string): boolean => /\b(me\s+)?(lembr[ae]r?|avis[ae]r?)\b.{0,60}\b(\d{1,2}\s?(h|:\d{2})|amanh[ãa]|hoje|segunda|ter[çc]a|quarta|quinta|sexta|s[áa]bado|domingo)\b|\blembrete\b/i.test(t);

/**
 * Executa a ferramenta pedida. Devolve o que entra na resposta: `fixo` troca o texto do padrinho; `anexo` vai depois dele.
 * `feita` = a ferramenta que REALMENTE rodou (pedido que não dá para cumprir vira "explicar").
 */
export async function executarFerramenta(d: DepsFerramentas, a: Alvo, p: Pedido): Promise<{ feita: Ferramenta; fixo?: string; anexo?: string }> {
  switch (p.ferramenta) {
    case "silenciar":
      await d.db.conselhoPadrinho.updateMany({ where: { estudoId: a.estudoId, userId: a.userId }, data: { silenciado: true } });
      return { feita: "silenciar", fixo: SILENCIADO };
    case "lembrar": {
      const novos = d.lembretes && d.db.zaeonLembrete ? await d.lembretes(a.mensagem, a.userId, a.agora).catch(() => []) : [];
      if (!novos.length) return { feita: "explicar" };
      await d.db.zaeonLembrete!.createMany({ data: novos.map((l) => ({ userId: a.userId, texto: l.texto, minutos: l.minutos, dias: l.dias, data: l.data, origem: "conselho" })) });
      const lista = novos.map((l) => d.descreverLembrete?.(l) ?? l.texto).join("; ");
      return { feita: "lembrar", anexo: `📌 Anotei: ${lista}.` };
    }
    case "proximo_passo": {
      const passo = String(p.passo ?? "").trim().slice(0, 240);
      if (!passoConcreto(passo)) return { feita: "explicar" };
      await d.memoria?.anotarContato({ estudoId: a.estudoId, pessoaId: a.userId, padrinhoKey: a.agentKey, texto: `Próximo passo combinado: ${passo}` }).catch(() => undefined);
      return { feita: "proximo_passo", anexo: `Seu próximo passo: ${passo}` };
    }
    case "levar_ao_conselho": {
      const travou = String(p.travou ?? "").trim().slice(0, 300);
      if (!travou || !d.memoria?.anotarPendencia) return { feita: "explicar" };
      await d.memoria.anotarPendencia({ estudoId: a.estudoId, pessoaId: a.userId, texto: travou }).catch(() => undefined);
      return { feita: "levar_ao_conselho", anexo: "Levei isso para o conselho: entra na próxima reunião." };
    }
    default:
      return { feita: "explicar" };
  }
}
