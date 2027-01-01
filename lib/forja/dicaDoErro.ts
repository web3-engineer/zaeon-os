/**
 * DICA EM DEGRAUS A PARTIR DO ERRO (PURO): lê a saída de erro de um teste de Python ou JavaScript e devolve até três
 * dicas, da mais leve à mais direta: (1) onde olhar, (2) o que o erro quer dizer, (3) como esse tipo de erro costuma
 * se consertar. Nunca dá a resposta do exercício: só conhece o tipo do erro, não a solução. A pessoa pede um degrau
 * por vez. Textos em português; a tela só oferece a dica quando a língua é português.
 */
export type DicaDoErro = { tipo: string; nome: string; linha: number | null; alvo: string | null; degraus: [string, string, string] };

const LINHA = [/File "<(?:exec|string|stdin)>", line (\d+)/g, /\bline (\d+)\b/gi, /<anonymous>:(\d+):\d+/g, /:(\d+):\d+\)?\s*$/gm];
function linhaDoErro(saida: string, linhasDoCodigo: number): number | null {
  for (const re of LINHA) { const ns = [...saida.matchAll(re)].map((m) => Number(m[1])).filter((n) => n > 0); if (ns.length) { const dentro = ns.filter((n) => !linhasDoCodigo || n <= linhasDoCodigo); return (dentro.length ? dentro : ns)[dentro.length ? dentro.length - 1 : ns.length - 1]; } }
  return null;
}
type Molde = { tipo: string; nome: string; re: RegExp; ondeNoTeste?: boolean; d2: (alvo: string | null) => string; d3: (alvo: string | null) => string };
const q = (a: string | null) => (a ? `“${a}”` : "esse nome");
const MOLDES: Molde[] = [
  { tipo: "recuo", nome: "Recuo errado", re: /IndentationError|TabError|unexpected indent|expected an indented block|unindent does not match/, d2: () => "No Python o recuo diz o que está dentro de quê. Aqui uma linha está recuada a mais, a menos, ou mistura tab com espaço.", d3: () => "Depois de uma linha que termina em dois-pontos, recue a seguinte com 4 espaços; linhas do mesmo bloco ficam com o mesmo recuo. Use só espaços." },
  { tipo: "sintaxe", nome: "Erro de escrita", re: /SyntaxError|Unexpected token|Unexpected end of input|Unexpected identifier|missing \) after|Invalid or unexpected token|unterminated string|was never closed|invalid syntax/i, d2: () => "O interpretador não conseguiu nem ler o código: falta ou sobra um símbolo. Costuma ser parêntese, colchete, chave, aspas ou dois-pontos.", d3: () => "Conte os pares na linha apontada e na anterior: cada ( precisa do seu ), cada aspa que abre precisa fechar, e em Python if, for, def e while terminam em dois-pontos." },
  { tipo: "nome", nome: "Nome que não existe", re: /NameError: name '([^']+)' is not defined|ReferenceError: ([\w$]+) is not defined|([\w$]+) is not defined/, d2: (a) => `O código usa ${q(a)}, mas nada com esse nome foi criado antes desse ponto.`, d3: (a) => `Confira três coisas: a grafia de ${q(a)} (maiúsculas contam), se ele foi criado antes de ser usado, e se o teste espera uma função ou variável com exatamente esse nome.` },
  { tipo: "afirmacao", nome: "O teste não passou", re: /AssertionError|Assertion failed|expected .* (?:to (?:be|equal)|but got)|Expected:|\bassert\b.*(?:==|!=)/i, ondeNoTeste: true, d2: () => "O código rodou até o fim, mas devolveu um valor diferente do que o teste esperava. Não é erro de escrita: é a conta ou a lógica.", d3: () => "Leia no teste qual entrada foi usada e que saída era esperada; faça essa conta à mão e compare com o que a sua função devolve (imprima o valor antes do return)." },
  { tipo: "nada", nome: "Valor vazio usado como se tivesse algo", re: /'NoneType' object|Cannot read propert(?:y|ies) of (?:undefined|null)(?: \(reading '([^']+)'\))?|(?:undefined|null) is not (?:an object|iterable)|NoneType/, d2: (a) => `Alguma coisa que deveria ter um valor está vazia (None, undefined ou null) e o código tentou usar${a ? ` ${q(a)} dela` : " como se não estivesse"}.`, d3: () => "O caso mais comum é a função que calcula mas não devolve: confira se ela termina com return. Depois veja se a variável recebeu valor antes do uso." },
  { tipo: "nao_funcao", nome: "Chamou algo que não é função", re: /([\w$.]+) is not a function|'(\w+)' object is not callable/, d2: (a) => `O código pôs parênteses depois de ${q(a)}, mas isso não é uma função.`, d3: (a) => `Veja se ${q(a)} foi escrito certo, se você não deu a uma variável o mesmo nome de uma função, e se o método existe mesmo nesse tipo de dado.` },
  { tipo: "tipo", nome: "Tipos que não combinam", re: /TypeError/, d2: () => "A operação recebeu um tipo de dado que ela não aceita, por exemplo somar texto com número ou passar argumentos a mais ou a menos.", d3: () => "Imprima o tipo de cada valor da linha apontada. Converta quando precisar (int, float, str, Number, String) e confira quantos argumentos a função pede." },
  { tipo: "indice", nome: "Posição que não existe", re: /IndexError|list index out of range|string index out of range|RangeError: Invalid array length/, d2: () => "O código pediu uma posição que a lista ou o texto não tem.", d3: () => "A contagem começa em 0, então a última posição é o tamanho menos 1. Confira o limite do laço e o caso de lista vazia." },
  { tipo: "chave", nome: "Chave que não existe", re: /KeyError: (?:'([^']+)'|(\S+))/, d2: (a) => `O dicionário não tem a chave ${q(a)}.`, d3: () => "Confira a grafia da chave e se ela foi posta antes. Quando a chave pode faltar, use .get(chave, padrão) ou teste com in." },
  { tipo: "atributo", nome: "Método ou atributo que não existe", re: /AttributeError: '(\w+)' object has no attribute '(\w+)'|AttributeError/, d2: (a) => `Esse tipo de dado não tem ${a ? `nada chamado ${q(a)}` : "o método ou atributo pedido"}.`, d3: () => "Veja de que tipo é o valor antes do ponto (imprima type(x)) e qual é o nome certo do método para esse tipo; lista, texto e dicionário têm métodos diferentes." },
  { tipo: "zero", nome: "Divisão por zero", re: /ZeroDivisionError|division by zero/, d2: () => "Uma divisão recebeu zero embaixo.", d3: () => "Descubra de onde vem o divisor e trate o caso zero antes de dividir (lista vazia na média é o caso clássico)." },
  { tipo: "valor", nome: "Valor que não serve", re: /ValueError/, d2: () => "O tipo do dado está certo, mas o valor não serve para a operação, por exemplo converter “abc” em número.", d3: () => "Imprima o valor que chega na linha apontada. Limpe ou valide antes de converter (strip, conferir se é dígito)." },
  { tipo: "recursao", nome: "Chamadas sem fim", re: /RecursionError|Maximum call stack size exceeded|maximum recursion depth/, d2: () => "A função chama a si mesma sem parar.", d3: () => "Toda recursão precisa de um caso que para (o caso base) e de cada chamada ficar mais perto dele. Confira os dois." },
  { tipo: "modulo", nome: "Módulo que não existe aqui", re: /ModuleNotFoundError|ImportError|Cannot find module|No module named/, d2: () => "O código importa algo que não existe neste ambiente de prática.", d3: () => "Aqui roda só a biblioteca padrão. Confira a grafia do import ou resolva sem esse pacote." },
  { tipo: "tempo", nome: "Demorou demais", re: /timed out|timeout/i, d2: () => "O código não terminou no tempo: quase sempre é um laço que nunca acaba.", d3: () => "No while, confira se a condição muda a cada volta. Num for sobre lista, não acrescente itens à lista que está percorrendo." },
];
/** lê a saída de erro; `null` quando não há erro para explicar */
export function dicaDoErro(saida: string, codigo = ""): DicaDoErro | null {
  const s = String(saida ?? "").slice(-6000); if (!s.trim()) return null;
  const linhas = codigo ? codigo.split(/\r?\n/).length : 0, linha = linhaDoErro(s, linhas);
  for (const m of MOLDES) {
    const a = s.match(m.re); if (!a) continue;
    const alvo = m.tipo === "atributo" ? a[2] ?? null : (a.slice(1).find((x) => x) ?? null);
    const noCodigo = linha !== null && (!linhas || linha <= linhas) && !m.ondeNoTeste;
    return { tipo: m.tipo, nome: m.nome, linha: noCodigo ? linha : null, alvo, degraus: [noCodigo ? `Olhe a linha ${linha} do seu código${m.tipo === "sintaxe" || m.tipo === "recuo" ? " e a que vem logo antes" : ""}.` : m.ondeNoTeste ? "O erro apareceu na conferência do teste: o seu código rodou, mas o resultado não bateu." : "A mensagem não diz a linha: leia o erro de baixo para cima, a última linha é a que explica.", m.d2(alvo), m.d3(alvo)] };
  }
  if (!/Error|Exception|Traceback|erro/i.test(s)) return null;
  return { tipo: "outro", nome: "Erro que eu não reconheci", linha, alvo: null, degraus: [linha ? `Olhe a linha ${linha} do seu código.` : "Leia o erro de baixo para cima: a última linha é a que explica.", "Não reconheci esse tipo de erro; a última linha da mensagem costuma dizer o nome dele e o motivo.", "Copie a última linha do erro e pergunte no chat da lição, junto com o trecho do código."] };
}
