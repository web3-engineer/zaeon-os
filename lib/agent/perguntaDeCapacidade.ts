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
 * roteada a resposta não podia ser "sim, busco na internet".
 *
 * O CONSERTO DE VERDADE não é esta regex: é a intenção `sobre_a_aura` (contracts) com exemplos no kNN (roteadorKnn —
 * DADO, generaliza pra frases que ninguém escreveu) e o roteamento com a pergunta anterior quando a mensagem é uma
 * continuação curta (lib/agent/continuacao). Esta função ficou como REDE DE SEGURANÇA determinística por cima do voto
 * (e pro fallback sem rede), e `pedidoConcreto` desfaz um voto em `sobre_a_aura` quando há tema ou objeto concreto.
 * Não cresça a regex caso a caso: frase nova que escapa vira EXEMPLO no kNN.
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
const CONCRETO = /(^|\s)(esse|essa|esses|essas|este|esta|estes|estas|isso|isto|aquele|aquela|meu|minha|meus|minhas|mandei|enviei|anexei|anexado|anexada|anexados|enviado|enviada|enviados|enviadas|mandado|mandada|subi|carreguei|colei|acima|abaixo)(\s|$)/;

/**
 * As palavras que uma pergunta SOBRE A AURA usa — marcador, verbo, meio e as de ligação. Sobrou palavra fora daqui, a
 * mensagem tem ASSUNTO ou TAREFA ("buscar na internet artigos de DENGUE", "pode me ENSINAR a buscar na internet?") e
 * não é pergunta de capacidade, com ou sem "sobre". (Revisão do PR #932: "sobre" sozinho não pegava o tema implícito.)
 */
const VOCABULARIO = new Set((
  "a o as os um uma de do da dos das em no na nos nas pra para pro com e ou se me te voce vc tu aura eu " +
  "aqui tambem ja ai mesmo hoje agora ainda tipo assim " +
  "consegue conseguiria consegues pode poderia podes da tem como possivel sabe sabes capaz acesso fazer faz " +
  // verbos (o mesmo conjunto do VERBO)
  "ler le lendo buscar busca busco pesquisar pesquisa procurar procura acessar acessa abrir abre navegar navega entrar " +
  "ver ve enxergar enxerga olhar ouvir ouve escutar baixar baixa enviar envia mandar manda rodar roda executar executa " +
  "lembrar lembra gerar gera criar cria desenhar desenha falar fala entender entende analisar analisa receber recebe " +
  "usar usa anexar transcrever traduzir traduz assistir assiste " +
  // meios (o mesmo conjunto do MEIO)
  "internet web online google navegador site sites pagina paginas link links url urls documento documentos doc docs " +
  "arquivo arquivos anexo anexos pdf pdfs word docx planilha planilhas excel csv imagem imagens foto fotos figura " +
  "figuras print prints video videos youtube audio audios voz codigo codigos repositorio github email e-mail whatsapp " +
  "mensagem mensagens conversa conversas anteriores memoria livro livros"
).split(" "));

/**
 * A mensagem fala de um TEMA ou de um objeto concreto (anexo, link, "esse pdf") → é tarefa, nunca `sobre_a_aura`.
 * O roteador usa isto pra desfazer um voto do kNN/modelo em `sobre_a_aura` que mandaria "pode abrir esse pdf?" pro
 * cardápio em vez de ler o arquivo.
 */
export function pedidoConcreto(texto: string): boolean {
  const t = norm(texto);
  if (/https?:\/\//.test(t)) return true;
  const limpo = t.replace(/[?!.,;:]/g, " ").split(" ").filter(Boolean).join(" ");
  return TEMA.test(limpo) || CONCRETO.test(limpo);
}

/**
 * Acima disso a mensagem é pedido com conteúdo, não pergunta sobre a Aura. É teto de uma REDE DE SEGURANÇA: a pergunta
 * de capacidade longa e prolixa fica com o kNN (classe `sobre_a_aura`), que não depende de contar palavra.
 */
export const MAX_PALAVRAS_CAPACIDADE = 12;

export function perguntaDeCapacidade(texto: string): boolean {
  const t = norm(texto);
  if (!t || /https?:\/\//.test(t)) return false;
  const palavras = t.replace(/[?!.,;:]/g, " ").split(" ").filter(Boolean);
  if (palavras.length > MAX_PALAVRAS_CAPACIDADE) return false;
  const limpo = palavras.join(" ");
  if (TEMA.test(limpo) || CONCRETO.test(limpo)) return false;
  if (!MEIO.test(limpo) || !VERBO.test(limpo)) return false;
  if (palavras.some((p) => !VOCABULARIO.has(p))) return false;     // sobrou assunto/tarefa → não é sobre a Aura
  // "e buscar na internet?" — a elipse curta com verbo continua uma pergunta de capacidade. ("e links?" SEM verbo é
  // ambíguo — "me passa os links também" depois de um pedido de fontes —, então fica pro kNN com a pergunta anterior.)
  if (ELIPSE.test(limpo) && palavras.length <= 6) return true;
  return MARCADOR.test(limpo);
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
