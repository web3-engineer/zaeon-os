/**
 * lib/agent/perguntaDeCapacidade.ts — a pessoa perguntou o que a AURA consegue fazer. PURO.
 *
 * O DEFEITO (conversa do dono, 07/12/2026, conferida no ChatTurn de prod):
 *   "voce consegue ler documentos" → "Sim, consigo ler documentos fornecidos."
 *   "e buscar na internet?"        → o roteador por similaridade leu "buscar" como `pesquisar_fontes`; o turno buscou
 *                                    10 papers + 22 páginas sobre COMO FUNCIONA UM BUSCADOR, desenhou "Papers por ano —
 *                                    e buscar na internet" e o rascunho respondeu "A base de documentos fornecida não
 *                                    contém nenhuma referência ao objetivo de buscar na internet".
 *
 * A pergunta não era sobre um tema: era sobre a Aura. Nenhum caminho do harness tratava isso — o roteador não tinha a
 * classe, e o prompt do rascunho PROÍBE falar de si ("NUNCA fale sobre você mesma… ferramentas"), então mesmo bem
 * roteada a resposta não podia ser "sim, busco na internet". Esta função é a regra determinística que manda o turno
 * pra `conversa` (sem coleta, sem gráfico) e libera o rascunho a responder pelo cardápio de capacidades.
 *
 * O CRITÉRIO é VERBO DE CAPACIDADE + MEIO (internet, documento, PDF, link, imagem…), com um marcador de pergunta sobre
 * a Aura ("você consegue", "dá pra", ou a elipse "e <verbo> …?" que continua uma pergunta dessas). O MEIO é o que
 * separa "você consegue ler PDF?" (capacidade) de "você pode me explicar a mitose?" (pedido educado com tema) — e
 * "sobre <tema>" desfaz o resto: "consegue buscar na internet sobre a crise hídrica?" é tarefa, não pergunta.
 */

const norm = (s: string) => (s || "").normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase().replace(/\s+/g, " ").trim();

/** pergunta sobre a Aura: "você consegue", "vc pode", "consegue", "dá pra", "tem como", "é possível", "sabe" */
const MARCADOR = /(^|\s)((voce|vc|tu|aura)\s+(consegue|pode|sabe|e capaz de|tem acesso|tem como|ja|tambem)|consegue|conseguiria|pode|poderia|da pra|da para|tem como|e possivel|sabe|voce|vc)(\s|$)/;
/** a elipse que continua a pergunta anterior: "e buscar na internet?", "e ler pdf?", "e imagens?" */
const ELIPSE = /^(e|e se|e quanto a|e pra|e para)\s/;

/** o que a Aura pode ou não fazer (infinitivo, 1ª/3ª pessoa do presente) */
const VERBO = /(^|\s)(ler|le|lendo|buscar|busca|busco|pesquisar|pesquisa|procurar|procura|acessar|acessa|abrir|abre|navegar|navega|entrar|ver|ve|enxergar|enxerga|olhar|ouvir|ouve|escutar|baixar|baixa|enviar|envia|mandar|manda|rodar|roda|executar|executa|lembrar|lembra|gerar|gera|criar|cria|desenhar|desenha|falar|fala|entender|entende|analisar|analisa|receber|recebe|usar|usa|anexar|transcrever|traduzir|traduz|assistir|assiste|acesso)(\s|$)/;
/** o MEIO / canal — o que transforma o verbo numa pergunta de capacidade */
const MEIO = /(^|\s)(internet|web|online|google|navegador|site|sites|pagina|paginas|link|links|url|urls|documento|documentos|doc|docs|arquivo|arquivos|anexo|anexos|pdf|pdfs|word|docx|planilha|planilhas|excel|csv|imagem|imagens|foto|fotos|figura|figuras|print|prints|video|videos|youtube|audio|audios|voz|codigo|codigos|repositorio|github|email|e-mail|whatsapp|mensagem|mensagens|conversas? anteriores|memoria|livro|livros)(\s|[?.!,]|$)/;
/** tema explícito → é tarefa ("consegue buscar na internet SOBRE a crise hídrica?") */
const TEMA = /(^|\s)(sobre|acerca|a respeito|referente)(\s|$)/;
/**
 * objeto CONCRETO → é tarefa sobre um arquivo/link que existe ("pode abrir ESSE pdf?", "consegue ler o documento que
 * eu mandei?"). Mandar isso pra `conversa` faria a Aura responder "sim" sem ler o anexo — pior que o defeito original.
 */
const CONCRETO = /(^|\s)(esse|essa|esses|essas|este|esta|estes|estas|isso|isto|aquele|aquela|meu|minha|meus|minhas|mandei|enviei|anexei|anexado|anexada|colei|acima|abaixo)(\s|$)/;

/** Acima disso a mensagem é pedido com conteúdo, não pergunta sobre a Aura. */
export const MAX_PALAVRAS_CAPACIDADE = 12;

export function perguntaDeCapacidade(texto: string): boolean {
  const t = norm(texto);
  if (!t || /https?:\/\//.test(t)) return false;
  const palavras = t.replace(/[?!.,;:]/g, " ").split(" ").filter(Boolean);
  if (palavras.length > MAX_PALAVRAS_CAPACIDADE) return false;
  const limpo = palavras.join(" ");
  if (TEMA.test(limpo) || CONCRETO.test(limpo)) return false;
  if (!MEIO.test(limpo)) return false;
  // "e buscar na internet?" / "e pdf?" — a elipse curta é continuação de pergunta de capacidade
  if (ELIPSE.test(limpo) && palavras.length <= 6) return true;
  return MARCADOR.test(limpo) && VERBO.test(limpo);
}

/**
 * A diretiva do rascunho quando o turno é pergunta de capacidade. Ela SUSPENDE, só neste turno, a regra "nunca fale
 * de você" — que existe pra resposta de TEMA não virar cardápio de features, e aqui é exatamente o que foi perguntado.
 */
export const DIRETIVA_CAPACIDADE =
  "ESTE TURNO É UMA PERGUNTA SOBRE O QUE VOCÊ CONSEGUE FAZER (não sobre um tema). Aqui, e só aqui, a regra de não falar " +
  "de você/ferramentas NÃO vale. Responda direto pelo bloco \"O QUE VOCÊ EXECUTA\": comece com sim ou não, diga em uma " +
  "frase COMO a pessoa usa (ex.: anexar com 📎, colar o link, pedir \"busca na internet sobre X\") e, se for \"não\", o " +
  "caminho que existe. Se a mensagem for curta e começar com \"e …?\", ela continua a pergunta anterior da conversa. " +
  "NUNCA responda que a base de documentos não contém a informação: a pergunta não é sobre a base. Sem fontes, sem " +
  "proximos_passos de estudo.";
