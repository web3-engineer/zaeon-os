/**
 * lib/obras/exemplo.ts — dados de EXEMPLO para a prévia sem login (app/zz-biblioteca). Passam pelas mesmas funções da
 * vida real (montarObra, montarGrafo). As obras são livros abertos ou em domínio público que existem; os trechos entre
 * aspas são só os que constam, letra por letra, nas edições em domínio público. Nada disto vai para o banco.
 */
import { montarObra } from "./chave";
import { montarGrafo, type GrafoDaMemoria, type Memoria } from "./grafo";
import type { EstadoLigacao, Ligacao, LivroNaEstante, Obra, Prateleira } from "./tipos";

type Semente = { id: string; r: Parameters<typeof montarObra>[0]; prateleira: Prateleira; progresso?: number; aMao?: boolean };
const OBRAS: Semente[] = [
  { id: "a".repeat(23) + "1", prateleira: "lendo", progresso: 0.35, aMao: true, r: { tipo: "livro", titulo: "Anatomy and Physiology 2e", autores: ["J. Gordon Betts", "Kelly A. Young", "James A. Wise"], ano: 2022, veiculo: "OpenStax", url: "https://openstax.org/details/books/anatomy-and-physiology-2e", lerUrl: "https://openstax.org/details/books/anatomy-and-physiology-2e", pdfUrl: "https://example.org/previa-sem-pdf.pdf", licenca: "CC BY 4.0", paginas: 1300, catalogos: ["openstax"] } },
  { id: "a".repeat(23) + "2", prateleira: "referencias", r: { tipo: "livro", titulo: "Biology 2e", autores: ["Mary Ann Clark", "Matthew Douglas", "Jung Choi"], ano: 2018, veiculo: "OpenStax", url: "https://openstax.org/details/books/biology-2e", licenca: "CC BY 4.0", paginas: 1500, catalogos: ["openstax"] } },
  { id: "a".repeat(23) + "3", prateleira: "referencias", r: { tipo: "livro", titulo: "On the Origin of Species", autores: ["Charles Darwin"], ano: 1859, veiculo: "John Murray", url: "https://www.gutenberg.org/ebooks/1228", licenca: "Domínio público", paginas: 502, catalogos: ["gutenberg"] } },
  { id: "a".repeat(23) + "4", prateleira: "lidos", progresso: 1, aMao: true, r: { tipo: "livro", titulo: "The Elements", autores: ["Euclides"], veiculo: "Tradução de T. L. Heath", url: "https://www.gutenberg.org/ebooks/21076", licenca: "Domínio público", paginas: 400, catalogos: ["gutenberg"] } },
  { id: "a".repeat(23) + "5", prateleira: "referencias", r: { tipo: "livro", titulo: "The Mathematical Principles of Natural Philosophy", autores: ["Isaac Newton"], ano: 1729, veiculo: "Tradução de Andrew Motte", url: "https://www.gutenberg.org/ebooks/28233", licenca: "Domínio público", paginas: 600, catalogos: ["gutenberg"] } },
  { id: "a".repeat(23) + "6", prateleira: "para_ler", aMao: true, r: { tipo: "livro", titulo: "University Physics Volume 1", autores: ["William Moebs", "Samuel J. Ling", "Jeff Sanny"], ano: 2016, veiculo: "OpenStax", url: "https://openstax.org/details/books/university-physics-volume-1", licenca: "CC BY 4.0", paginas: 950, catalogos: ["openstax"] } },
  { id: "a".repeat(23) + "7", prateleira: "referencias", r: { titulo: "Como o rim concentra a urina (resumo de aula)", url: "https://example.org/aula-rim" } },
  { id: "a".repeat(23) + "8", prateleira: "para_ler", aMao: true, r: { tipo: "livro", titulo: "Introduction to Python Programming", autores: ["Udayan Das", "Aubrey Lawson", "Chris Mayfield"], ano: 2024, veiculo: "OpenStax", url: "https://openstax.org/details/books/introduction-python-programming", licenca: "CC BY 4.0", paginas: 380, catalogos: ["openstax"] } },
];

type Linha = [texto: string, obra?: number, estado?: EstadoLigacao, trecho?: string, pagina?: number];
const ASSUNTOS: { id: string; nome: string; linhas: Linha[] }[] = [
  { id: "rim", nome: "Como o rim filtra o sangue", linhas: [
    ["O néfron é a unidade funcional do rim.", 1, "conferida", undefined, 1215],
    ["Cada rim tem cerca de um milhão de néfrons.", 1, "conferida", undefined, 1216],
    ["A filtração acontece no glomérulo, por pressão.", 1, "conferida"],
    ["A alça de Henle cria o gradiente que permite concentrar a urina.", 7, "citada"],
    ["O túbulo proximal reabsorve a maior parte da água e do sódio filtrados.", 1, "citada"],
    ["O hormônio antidiurético aumenta a reabsorção de água no ducto coletor.", 1, "conferida"],
    ["A taxa de filtração glomerular de um adulto fica perto de 125 mL por minuto.", 1, "citada"],
    ["O rim produz eritropoetina.", 2, "conferida"],
    ["A urina é formada só no glomérulo.", 1, "contestada"],
    ["Você prefere estudar o rim por desenho, não por texto."],
    ["Você travou na diferença entre filtração e secreção."],
    ["A creatinina é usada para estimar a filtração.", 7, "citada"],
  ] },
  { id: "evolucao", nome: "Seleção natural", linhas: [
    ["A seleção natural age sobre variações que já existem na população.", 3, "conferida"],
    ["Darwin fecha o livro dizendo que há grandeza nessa visão da vida.", 3, "conferida", "There is grandeur in this view of life"],
    ["Populações tendem a crescer mais do que os recursos permitem.", 3, "citada"],
    ["Mutações são a fonte primária de variação genética.", 2, "conferida"],
    ["A deriva genética pesa mais em populações pequenas.", 2, "citada"],
    ["Especiação alopátrica começa com uma barreira geográfica.", 2, "conferida"],
    ["Darwin conhecia os trabalhos de Mendel quando escreveu a Origem.", 3, "contestada"],
    ["Você pediu exemplos com tentilhões."],
    ["A seleção sexual explica caracteres que não ajudam a sobreviver.", 3, "citada"],
    ["Homologia indica ancestral comum.", 2, "citada"],
  ] },
  { id: "geometria", nome: "Geometria de Euclides", linhas: [
    ["Ponto é o que não tem partes.", 4, "conferida", "A point is that which has no part."],
    ["Linha é comprimento sem largura.", 4, "conferida", "A line is breadthless length."],
    ["A soma dos ângulos internos de um triângulo é dois retos.", 4, "conferida"],
    ["O quinto postulado é o das paralelas.", 4, "citada"],
    ["Em todo triângulo retângulo, o quadrado da hipotenusa é a soma dos quadrados dos catetos.", 4, "conferida"],
    ["Você resolveu a demonstração do triângulo isósceles sozinho."],
    ["Há infinitos números primos.", 4, "conferida"],
    ["Existem geometrias em que o quinto postulado não vale."],
  ] },
  { id: "mecanica", nome: "Leis de Newton", linhas: [
    ["Um corpo mantém seu estado de repouso ou de movimento uniforme se nenhuma força o obrigar a mudar.", 5, "conferida", "Every body perseveres in its state of rest, or of uniform motion in a right line, unless it is compelled to change that state by forces impressed thereon."],
    ["A força resultante é igual à massa vezes a aceleração.", 6, "citada"],
    ["A toda ação corresponde uma reação igual e contrária.", 5, "conferida"],
    ["O atrito estático é maior do que o cinético, em geral.", 6, "citada"],
    ["Peso e massa são grandezas diferentes.", 6, "citada"],
    ["Você errou duas vezes o sinal da aceleração em plano inclinado."],
    ["Em queda livre, sem ar, todos os corpos têm a mesma aceleração.", 6, "conferida"],
    ["A gravitação cai com o quadrado da distância.", 5, "conferida"],
    ["Corpos mais pesados caem mais rápido no vácuo.", 6, "contestada"],
  ] },
  { id: "geral", nome: "Conversas", linhas: [
    ["Você estuda melhor de manhã."],
    ["Você quer terminar o estudo do rim antes da prova de fevereiro."],
    ["Você gosta de respostas curtas, com um exemplo."],
    ["Você pediu para a Aura falar menos formal."],
    ["Você está aprendendo Python para analisar dados do laboratório."],
  ] },
];

export function exemploDeBiblioteca(): { grafo: GrafoDaMemoria; livros: LivroNaEstante[]; obras: Obra[]; ligacoes: Ligacao[] } {
  const obras: Obra[] = OBRAS.map((s) => ({ ...montarObra(s.r)!, id: s.id }));
  const memorias: Memoria[] = [];
  const ligacoes: Ligacao[] = [];
  let dia = 0;
  for (const a of ASSUNTOS) a.linhas.forEach(([texto, obra, estado, trecho, pagina], i) => {
    const id = `${a.id}-${i}`;
    dia += 1;
    // o assunto "conversas" é o que os agentes guardaram conversando; os outros são memórias de estudo
    const tipo = a.id === "conversas" || a.id === "geral" ? "gaveta" as const : "no" as const;
    memorias.push({ id, tipo, texto, assunto: a.id, assuntoNome: a.nome, em: new Date(Date.UTC(2026, 10, 1 + (dia % 28), 12)).toISOString(), peso: 0.3 + ((i * 37) % 60) / 100 });
    if (obra && estado) ligacoes.push({ userId: "exemplo", obraId: OBRAS[obra - 1].id, alvo: { tipo, id }, afirmacao: texto, estado, origem: "estudo", trecho, localizador: pagina ? { pagina } : undefined, escopo: a.id });
  });
  const grafo = montarGrafo(memorias, ligacoes, obras);
  const apoios = new Map(grafo.livros.map((l) => [l.id, l.apoios]));
  const livros: LivroNaEstante[] = obras.map((o, i) => ({
    ...o, prateleira: OBRAS[i].prateleira, progresso: OBRAS[i].progresso ?? 0, aMao: !!OBRAS[i].aMao, apoios: apoios.get(o.id!) ?? { conferida: 0, citada: 0, contestada: 0 },
  }));
  return { grafo, livros, obras, ligacoes };
}
