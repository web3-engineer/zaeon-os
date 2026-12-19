/**
 * lib/estudo/artefatos — o cardápio do "+" da sala: o que a pessoa cria à mão numa lição (bloco de notas, lista,
 * tabela, diagrama, código) — cada um nasce com um começo pronto e abre direto no editor. "Outra coisa" não cria
 * arquivo: vira um pedido pra Aura na conversa da lição (ela gera e salva na lição, como sempre).
 */
export type TipoCriavel = "texto" | "diagrama" | "codigo";

export type ModeloArtefato = {
  id: string;
  rotulo: string;
  /** uma linha do que é, no cardápio */
  dica: string;
  /** o nome do arquivo (o servidor numera se já houver um igual na lição) */
  arquivo: string;
  tipo: TipoCriavel;
  lang?: "tsx" | "python" | "html" | "sql";
  conteudo: string;
};

export const ARTEFATOS: readonly ModeloArtefato[] = [
  { id: "notas", rotulo: "Bloco de notas", dica: "Escreva livre, em markdown", arquivo: "Notas.md", tipo: "texto", conteudo: "" },
  { id: "lista", rotulo: "Lista de tarefas", dica: "Itens pra marcar como feitos", arquivo: "Lista.md", tipo: "texto", conteudo: "- [ ] \n" },
  { id: "tabela", rotulo: "Tabela", dica: "Linhas e colunas", arquivo: "Tabela.md", tipo: "texto", conteudo: "| Coluna 1 | Coluna 2 |\n| --- | --- |\n|  |  |\n" },
  { id: "diagrama", rotulo: "Diagrama", dica: "Fluxo em mermaid", arquivo: "Diagrama.diagrama", tipo: "diagrama", conteudo: '```mermaid\nflowchart LR\n  A["Ideia"] --> B["Próximo passo"]\n```\n' },
  { id: "tsx", rotulo: "Código React", dica: "Um componente que roda", arquivo: "App.tsx", tipo: "codigo", lang: "tsx", conteudo: "export default function App() {\n  return <h1>Olá!</h1>;\n}\n" },
  { id: "python", rotulo: "Código Python", dica: "Um script", arquivo: "script.py", tipo: "codigo", lang: "python", conteudo: 'print("Olá!")\n' },
  { id: "html", rotulo: "Página HTML", dica: "HTML com CSS", arquivo: "pagina.html", tipo: "codigo", lang: "html", conteudo: "<!doctype html>\n<html lang=\"pt-BR\">\n  <body>\n    <h1>Olá!</h1>\n  </body>\n</html>\n" },
];

export const modeloDe = (id: string): ModeloArtefato | undefined => ARTEFATOS.find((m) => m.id === id);

/** o pedido de "Outra coisa", do jeito que vai pra conversa da lição */
export function pedidoParaAura(descricao: string): string | null {
  const d = descricao.trim().replace(/\s+/g, " ").slice(0, 400);
  return d.length >= 3 ? `Cria nesta lição: ${d}` : null;
}

/** o evento que leva um pedido do "+" pra caixa da conversa da lição (só uma caixa fica montada por vez) */
export const EVT_PEDIR_AURA = "zaeon:estudo:pedir-aura";

/**
 * o "Outra coisa" do "+" → a caixa da conversa da lição. A conversa pode estar fechada (ainda nem montou): o pedido
 * fica guardado até uma caixa pegar (pegarPedidoDaSala), e o evento avisa a caixa que já está na tela.
 */
let pendente: string | null = null;
export function pedidoPraConversa(texto: string): void {
  pendente = texto;
  if (typeof window !== "undefined") window.dispatchEvent(new CustomEvent(EVT_PEDIR_AURA));
}
export function pegarPedidoDaSala(): string | null {
  const t = pendente;
  pendente = null;
  return t;
}

/**
 * dez/2026: a dúvida sai de DENTRO do texto (o botãozinho depois de cada parte da lição, no Visor). Ela não manda
 * nada sozinha: abre a conversa com a caixa já começada ("Sobre “Backpropagation”: ") e a pessoa escreve a pergunta.
 * Como o pedido do "+", fica guardada até uma caixa montar (a conversa começa fechada).
 */
export const EVT_RASCUNHO_AURA = "zaeon:estudo:rascunho-aura";
let rascunho: string | null = null;
export const rascunhoDaDuvida = (assunto: string): string => {
  const a = assunto.trim().replace(/\s+/g, " ").slice(0, 120);
  return a ? `Sobre “${a}”: ` : "";
};
export function rascunhoPraConversa(texto: string): void {
  rascunho = texto;
  if (typeof window !== "undefined") window.dispatchEvent(new CustomEvent(EVT_RASCUNHO_AURA));
}
export function pegarRascunhoDaSala(): string | null {
  const t = rascunho;
  rascunho = null;
  return t;
}
