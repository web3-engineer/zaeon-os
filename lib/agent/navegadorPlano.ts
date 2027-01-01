/**
 * lib/agent/navegadorPlano.ts — o planejador do agente de navegador servidor (F8). Puro e testável:
 * monta o prompt e LÊ a resposta do modelo. Nenhuma chamada de rede aqui.
 *
 * ⟦POR QUE A LEITURA DO PLANO RECUSA EM VEZ DE DEIXAR O LAÇO NEGAR⟧ O `runAgentic` já para em
 * `stop: "denied"` quando aparece escrita sem `approve`. Só que "denied" é um veredito mudo: o dono
 * leria "não aprovado pelo admin" quando a verdade é "esta porta é somente leitura, por desenho".
 * Então as ações de escrita saem do plano E são DEVOLVIDAS em `recusadas`, com o tipo. O cockpit diz
 * o que não foi feito e por quê — em vez de um run que para na metade sem explicar.
 *
 * As ações mantidas são só as que o driver servidor sabe fazer: navigate, read, find, screenshot,
 * done. `handoff` também é recusado: não há humano na página (ver navegadorServidor.ts).
 */
import type { AgenticAction, AgenticActionKind } from "@/lib/agent/agentic";
import { AGENTE_MAX_PASSOS } from "@/lib/agent/navegadorPolitica";

/** Os tipos que ESTA porta executa. Escrita e handoff ficam de fora por desenho, não por omissão. */
export const TIPOS_DE_LEITURA: readonly AgenticActionKind[] = ["navigate", "read", "find", "screenshot", "done"];

/**
 * O teto entra no prompt como PARÂMETRO (F9): com o container dedicado ele é 25, dentro do web é
 * 12. Deixá-lo congelado numa constante faria o prompt prometer um orçamento diferente do que o
 * laço concede — o modelo planejaria 25 passos e o laço cortaria em 12, sem ninguém dizer por quê.
 */
/** os tipos a mais que entram quando quem mandou a tarefa deixou o agente agir */
export const TIPOS_DE_ESCRITA: readonly AgenticActionKind[] = ["click", "type"];

const sistemaQueAge = (maxPassos: number) => `Você planeja a navegação de um agente num navegador headless no servidor. Nesta tarefa a pessoa DEIXOU o agente clicar e digitar.

Devolva JSON: { "acoes": [ { "kind": ..., "url": ..., "selector": ..., "text": ..., "label": ... } ] }

Tipos permitidos e NADA MAIS:
- "navigate" com "url" (http/https) — abre a página;
- "read" com "selector" opcional (CSS) — lê o texto (sem selector, lê o corpo todo);
- "find" com "selector" — confere se existe;
- "click" com "selector" (CSS) — clica num botão ou link;
- "type" com "selector" (CSS) e "text" — escreve num campo. Para enviar com Enter, termine "text" com \\n;
- "screenshot" — foto da página;
- "done" — encerra.

REGRAS DURAS:
- Nunca digite senha, código de verificação, cartão nem dado pessoal: o agente não faz login, não cria conta,
  não compra e não envia mensagem em nome de ninguém. Se a tarefa exigir isso, devolva uma única ação "done"
  com "label" dizendo o que a pessoa precisa fazer ela mesma.
- Clique e digite só o que a tarefa pede (buscar, filtrar, abrir a próxima página, expandir um trecho).
- Depois de clicar ou enviar, use "read" para ler o que apareceu.
- Só domínios liberados serão abertos; qualquer outro é barrado pela rede.
- No máximo ${maxPassos} ações. Prefira poucas.
- "label" é uma frase curta em português dizendo o passo (aparece para a pessoa).`;

export const sistemaDoPlano = (maxPassos: number = AGENTE_MAX_PASSOS, escrita = false) => escrita ? sistemaQueAge(maxPassos) : `Você planeja a navegação de um agente SOMENTE LEITURA, num navegador headless no servidor.

Devolva JSON: { "acoes": [ { "kind": ..., "url": ..., "selector": ..., "label": ... } ] }

Tipos permitidos e NADA MAIS:
- "navigate" com "url" (http/https) — abre a página;
- "read" com "selector" opcional (CSS) — lê o texto (sem selector, lê o corpo todo);
- "find" com "selector" — confere se existe;
- "screenshot" — foto da página;
- "done" — encerra.

REGRAS DURAS:
- Você NÃO pode clicar, digitar, preencher formulário, fazer login nem pedir ajuda humana. Não há
  humano na página e o driver recusa escrita. Se a tarefa exigir isso, devolva uma única ação
  "done" com "label" dizendo o que seria necessário e não é possível.
- Só domínios da allowlist do Leitor serão abertos; qualquer outro é barrado pela rede.
- No máximo ${maxPassos} ações. Prefira poucas: navegar e ler costuma bastar.
- "label" é uma frase curta em português dizendo o passo (aparece pro dono no cockpit).`;

export function promptDoPlano(instrucao: string): string {
  return `TAREFA: ${String(instrucao ?? "").slice(0, 2_000)}`;
}

export type PlanoDoAgente = {
  acoes: AgenticAction[];
  /** tipos que o modelo pediu e esta porta não faz (na ordem em que apareceram). */
  recusadas: string[];
};

const texto = (v: unknown): string | undefined => {
  const s = typeof v === "string" ? v.trim() : "";
  return s ? s : undefined;
};

/**
 * Lê a resposta do modelo. Tolerante à forma (aceita `{acoes}`, `{actions}` ou um array cru), porque
 * o modelo erra o invólucro com frequência e derrubar o run por isso seria desperdício; ESTRITA no
 * conteúdo, porque é aqui que entra o que vai rodar.
 */
export function lerPlanoDoAgente(bruto: unknown, maxPassos: number = AGENTE_MAX_PASSOS, escrita = false): PlanoDoAgente {
  const lista: unknown[] = Array.isArray(bruto)
    ? bruto
    : Array.isArray((bruto as { acoes?: unknown })?.acoes)
      ? ((bruto as { acoes: unknown[] }).acoes)
      : Array.isArray((bruto as { actions?: unknown })?.actions)
        ? ((bruto as { actions: unknown[] }).actions)
        : [];

  const acoes: AgenticAction[] = [];
  const recusadas: string[] = [];

  for (const item of lista) {
    if (!item || typeof item !== "object") continue;
    const o = item as Record<string, unknown>;
    const kind = String(o.kind ?? o.tipo ?? "").trim().toLowerCase();
    if (!kind) continue;
    const age = escrita && (TIPOS_DE_ESCRITA as readonly string[]).includes(kind);
    if (!age && !(TIPOS_DE_LEITURA as readonly string[]).includes(kind)) { recusadas.push(kind); continue; }
    if (acoes.length >= maxPassos) break;

    const a: AgenticAction = { kind: kind as AgenticActionKind };
    const url = texto(o.url);
    const selector = texto(o.selector) ?? texto(o.seletor);
    const label = texto(o.label) ?? texto(o.rotulo);
    // `navigate` sem url não é passo, é ruído: executá-lo chamaria goto("") e erraria o run inteiro.
    if (kind === "navigate") { if (!url) { recusadas.push("navigate_sem_url"); continue; } a.url = url; }
    // clicar/digitar sem alvo (ou digitar sem texto) não é passo: rodaria às cegas na página
    if (age && !selector) { recusadas.push(`${kind}_sem_seletor`); continue; }
    if (kind === "type") {
      const bruto = typeof o.text === "string" ? o.text : typeof o.texto === "string" ? o.texto : "";
      if (!bruto.trim()) { recusadas.push("type_sem_texto"); continue; }
      a.text = bruto.slice(0, 500);
    }
    if (selector) a.selector = selector;
    if (label) a.label = label;
    acoes.push(a);
  }

  return { acoes, recusadas };
}
