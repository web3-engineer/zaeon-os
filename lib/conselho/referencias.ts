/**
 * lib/conselho/referencias.ts — as REFERÊNCIAS da Árvore Septacentesimal (PURO; K3).
 *
 * Referência = um arquétipo de desenvolvimento ("produto web", "pesquisa experimental"…), não um
 * assunto. Cada uma diz os lugares do conselho, a pauta de cada um dos 7 níveis e o que conta como
 * "virou realidade". Teto de 100; o v1 nasce com 12, curadas à mão. Cada referência nova entra por PR.
 */
import type { Dominio } from "@/lib/estudo/gerador/tipos";
import type { Ficha } from "./ficha";
import type { PapelEspecialista } from "./especialistas";

export type Nivel = "interpretar" | "fundamentar" | "idear" | "decidir" | "construir" | "provar" | "lancar";
export const NIVEIS: readonly Nivel[] = ["interpretar", "fundamentar", "idear", "decidir", "construir", "provar", "lancar"];
export const ROTULO_NIVEL: Readonly<Record<Nivel, string>> = {
  interpretar: "Interpretar", fundamentar: "Fundamentar", idear: "Idear", decidir: "Decidir",
  construir: "Construir", provar: "Provar", lancar: "Lançar e evoluir",
};
export const REFERENCIAS_MAX = 100;

export type Lugar = { papel: PapelEspecialista; obrigatorio: boolean; quando?: (f: Ficha) => boolean };
export type PautaDoNivel = { titulo: string; perguntas: string[]; regras: string[] };
export type Referencia = {
  id: string; nome: string; familia: Dominio; descricao: string;
  /** De onde sai o conselho. */
  lugares: Lugar[];
  pautas: Record<Nivel, PautaDoNivel>;
  /** O que conta como "virou realidade". */
  provaDeMundo: string;
};

/* ── o que todo nível pergunta, em qualquer referência ─────────────────────────────────────── */
const BASE: Record<Nivel, { titulo: string; perguntas: string[]; regras: string[] }> = {
  interpretar: {
    titulo: "Interpretar o estudo: o que é, para quem e por quê",
    perguntas: ["Qual é o problema real, dito em uma frase que qualquer pessoa entende?", "O que o grupo já sabe e o que ainda é suposição?"],
    regras: ["Não proponha solução ainda: este nível só fecha o entendimento."],
  },
  fundamentar: {
    titulo: "Fundamentar: o que já se sabe e o que falta",
    perguntas: ["O que as fontes conferidas da Ficha sustentam e o que elas não cobrem?", "Que conceito o grupo precisa dominar antes de construir?"],
    regras: ["Fato sem fonte conferida entra como hipótese, com esse nome."],
  },
  idear: {
    titulo: "Idear: escolher o caminho entre as ideias do brainstorm",
    perguntas: ["Qual das opções resolve o problema com o menor esforço do grupo?", "O que há de novo em cada opção e como provar isso cedo?"],
    regras: ["Julgue a ideia, não o autor.", "Escolha UMA opção; as outras ficam registradas como galhos."],
  },
  decidir: {
    titulo: "Decidir o escopo do que vai ser construído",
    perguntas: ["O que entra na primeira versão e o que fica explicitamente de fora?", "Quem faz o quê, e em que ordem?"],
    regras: ["Escopo que não cabe no tempo do grupo é cortado aqui, não depois."],
  },
  construir: {
    titulo: "Construir: revisar o que está sendo feito e destravar",
    perguntas: ["O que já existe de verdade e o que só está planejado?", "Qual é o maior risco agora e qual passo o reduz?"],
    regras: ["O conselho revisa e orienta; quem constrói é a pessoa."],
  },
  provar: {
    titulo: "Provar: o que falta para estar pronto",
    perguntas: ["Como alguém de fora confere que isto funciona?", "O que ainda falha e precisa ser dito com honestidade?"],
    regras: ["'Pronto' tem critério conferível, não opinião."],
  },
  lancar: {
    titulo: "Lançar e evoluir: pôr no mundo e ouvir a resposta",
    perguntas: ["Para quem mostrar primeiro e como recolher a reação?", "O que o próximo ciclo deve mudar com o que o mundo respondeu?"],
    regras: ["Nada é publicado em nome da pessoa sem a aprovação dela."],
  },
};

const dadosPessoais = (f: Ficha) => /dado[s]? pessoa|cadastro|login|cpf|paciente|aluno|usu[aá]rio|localiza[cç][aã]o|sa[uú]de|menor/i.test(
  [f.pratico.problema, f.pratico.publico, f.pratico.podeVirar, f.academico.pergunta].join(" "),
);
const temGente = (f: Ficha) => /entrevist|question[aá]rio|participante|paciente|comunidade|crian[cç]a|volunt[aá]rio|pessoas/i.test(
  [f.academico.pergunta, f.pratico.publico, f.pratico.problema].join(" "),
);
const temNumero = (f: Ficha) => /medi[rç]|compar|efic[aá]cia|taxa|estat[ií]stic|amostra|experiment|correla/i.test(
  [f.academico.pergunta, f.academico.lacuna].join(" "),
);
const sempre = () => true;

const ob = (papel: PapelEspecialista): Lugar => ({ papel, obrigatorio: true });
const se = (papel: PapelEspecialista, quando: (f: Ficha) => boolean): Lugar => ({ papel, obrigatorio: false, quando });

/** Uma referência = a base + 1 pergunta própria por nível (na ordem de NIVEIS). */
function ref(
  id: string, nome: string, familia: Dominio, descricao: string, lugares: Lugar[], proprias: readonly [string, string, string, string, string, string, string],
  provaDeMundo: string, regrasExtras: Partial<Record<Nivel, string[]>> = {},
): Referencia {
  const pautas = Object.fromEntries(NIVEIS.map((n, i) => [n, {
    titulo: `${BASE[n].titulo} (${nome})`,
    perguntas: [...BASE[n].perguntas, proprias[i]],
    regras: [...BASE[n].regras, ...(regrasExtras[n] ?? [])],
  }])) as Record<Nivel, PautaDoNivel>;
  return { id, nome, familia, descricao, lugares, pautas, provaDeMundo };
}

export const REFERENCIAS: readonly Referencia[] = [
  ref("produto-web", "Produto web", "codigo", "Um site ou aplicação web que alguém de fora consegue abrir e usar.",
    [ob("estrategista_produto"), ob("design"), ob("front"), ob("back"), ob("qa"), se("seguranca", dadosPessoais), se("plataforma", sempre)],
    ["Quem abre este site e o que resolve em menos de um minuto?", "Que produto parecido existe e o que ele deixa a desejar?",
      "Qual ideia cabe numa única tela funcionando?", "Quais são as 3 telas e os dados da primeira versão?",
      "O caminho principal já funciona de ponta a ponta, mesmo feio?", "Uma pessoa de fora completa a tarefa sem ajuda?",
      "Em que endereço público isto fica e quem são as 5 primeiras pessoas a usar?"],
    "Um endereço público onde uma pessoa de fora do grupo completou a tarefa principal."),
  ref("api-publica", "API pública", "codigo", "Um serviço que outros programas chamam, com contrato e documentação.",
    [ob("back"), ob("plataforma"), ob("seguranca"), ob("qa"), ob("devx")],
    ["Quem vai chamar esta API e para fazer o quê?", "Que API parecida existe e por que não serve?",
      "Qual é o menor conjunto de rotas que já é útil?", "Qual é o contrato (rotas, erros, limites) da v1?",
      "Um cliente de exemplo já consegue chamar a rota principal?", "A documentação basta para alguém integrar sem perguntar?",
      "Onde a documentação é publicada e quem é o primeiro integrador?"],
    "Um integrador de fora do grupo fez uma chamada real seguindo só a documentação."),
  ref("app-mobile", "App mobile", "codigo", "Um aplicativo que roda no celular das pessoas.",
    [ob("estrategista_produto"), ob("design"), ob("front"), ob("qa"), se("back", sempre), se("performance", sempre), se("seguranca", dadosPessoais)],
    ["Em que momento do dia a pessoa pega o celular para isto?", "Que apps ela já usa para o mesmo fim?",
      "Qual ideia funciona sem internet boa?", "Qual é a única tarefa que a v1 faz bem?",
      "O app abre e faz a tarefa num celular simples?", "Três pessoas instalaram e usaram sem explicação?",
      "Como as primeiras pessoas instalam (link, loja, APK) e como contam o que acharam?"],
    "Três pessoas de fora instalaram e usaram no próprio celular."),
  ref("bot-atendimento", "Bot de atendimento", "codigo", "Um agente de conversa que atende pessoas num canal real (WhatsApp, site).",
    [ob("estrategista_produto"), ob("conteudo"), ob("back"), ob("qa"), ob("seguranca")],
    ["Que pergunta as pessoas repetem e ninguém responde a tempo?", "Como esse atendimento é feito hoje e onde falha?",
      "Que conversa curta já resolveria o caso mais comum?", "Quais 5 perguntas o bot responde e quando ele passa para um humano?",
      "O roteiro principal funciona numa conversa de verdade?", "O que o bot faz quando não sabe? Ele admite?",
      "Em que canal ele entra no ar e quem acompanha as primeiras conversas?"],
    "Dez conversas reais atendidas, com as que ele não soube encaminhadas a um humano.",
    { decidir: ["O bot nunca inventa resposta: sem base, ele encaminha."] }),
  ref("automacao", "Automação", "codigo", "Um fluxo que tira trabalho repetitivo das mãos de alguém.",
    [ob("entrega_enxuta"), ob("back"), ob("qa"), ob("operacoes_custos"), se("seguranca", dadosPessoais)],
    ["Que tarefa repetitiva consome tempo de quem, e quanto?", "Como ela é feita à mão hoje, passo a passo?",
      "Qual parte do fluxo dá o maior ganho se sumir primeiro?", "Qual é o gatilho, a entrada e a saída da v1?",
      "O fluxo roda sozinho uma vez, do começo ao fim?", "O que acontece quando a entrada vem errada?",
      "Quem passa a usar no dia a dia e quanto tempo isso devolve?"],
    "A tarefa rodou sozinha por uma semana para uma pessoa real, com o tempo economizado medido."),
  ref("pesquisa-experimental", "Pesquisa experimental", "pesquisa", "Um estudo que coleta dado novo para responder a uma pergunta.",
    [ob("metodologo"), ob("revisor_literatura"), ob("estatistico"), ob("editor_abnt"), se("etica_pesquisa", temGente), se("mentor_dominio", sempre)],
    ["Qual é a pergunta de pesquisa, em forma que um dado possa responder?", "O que a literatura conferida já respondeu sobre isso?",
      "Que desenho de estudo o grupo consegue executar de verdade?", "Qual é o protocolo: o que medir, em quem, quantas vezes?",
      "A coleta piloto funcionou e o que ela ensinou?", "A análise planejada responde à pergunta sem forçar o dado?",
      "Onde o resultado é apresentado e que dado fica aberto?"],
    "Um relatório com método, dado e limitação, apresentado a alguém da área fora do grupo.",
    { construir: ["Plano de análise escrito ANTES de olhar o dado."] }),
  ref("revisao-sistematica", "Revisão sistemática", "pesquisa", "Uma síntese rigorosa do que a literatura já mostrou sobre uma pergunta.",
    [ob("revisor_literatura"), ob("metodologo"), ob("editor_abnt"), se("estatistico", temNumero), se("mentor_dominio", sempre)],
    ["Qual é a pergunta, no formato população / intervenção / comparação / desfecho (ou equivalente)?", "Já existe revisão sobre isto? De quando?",
      "Que recorte torna a revisão viável e ainda útil?", "Quais são as bases, os termos e os critérios de inclusão?",
      "A triagem piloto mostra que os critérios funcionam?", "Outra pessoa repetiria a busca e chegaria aos mesmos estudos?",
      "Onde a revisão é publicada e como é mantida atualizada?"],
    "O protocolo e a tabela de estudos incluídos publicados, de forma que outra pessoa repita a busca."),
  ref("prototipo-eletronico", "Protótipo eletrônico", "hardware", "Um aparelho que mede ou faz algo no mundo físico.",
    [ob("engenheiro_principal"), ob("mentor_dominio"), ob("qa"), ob("operacoes_custos"), se("back", sempre), se("seguranca", dadosPessoais)],
    ["O que o aparelho mede ou faz, onde e para quem?", "Que kit ou projeto aberto parecido existe?",
      "Qual montagem funciona com as peças que o grupo consegue comprar?", "Qual é a lista de peças, o custo e o esquema da v1?",
      "A bancada já lê ou aciona o que precisa?", "O aparelho funciona fora da bancada, no lugar de uso, por um dia?",
      "Onde ele fica instalado e quem cuida dele?"],
    "Vídeo ou log do aparelho funcionando no lugar real de uso por pelo menos um dia.",
    { construir: ["Segurança elétrica vem antes de funcionar: tensão, corrente e aquecimento conferidos."] }),
  ref("material-educativo", "Material educativo", "saude", "Um material que ensina algo a um público real (cartilha, vídeo, oficina).",
    [ob("conteudo"), ob("mentor_dominio"), ob("etica_pesquisa"), ob("design"), se("revisor_literatura", sempre), se("qa", sempre)],
    ["Quem precisa aprender isto e o que muda na vida dela se aprender?", "O que as fontes conferidas dizem que deve ser ensinado?",
      "Que formato essa pessoa realmente consome?", "Qual é a mensagem central e o que fica de fora?",
      "O rascunho foi lido por alguém do público e foi entendido?", "Um profissional da área revisou e aprovou o conteúdo?",
      "Onde o material circula e como saber se alguém aprendeu?"],
    "O material entregue ao público com o aval escrito de um profissional humano da área.",
    {
      provar: ["Orientação de saúde só sai com aval de profissional humano da área."],
      lancar: ["Sem aval humano registrado, o material não é publicado."],
    }),
  ref("negocio-social", "Negócio social", "projeto", "Uma iniciativa que resolve um problema da comunidade e se sustenta.",
    [ob("estrategista_produto"), ob("operacoes_custos"), ob("entrega_enxuta"), ob("conteudo"), se("mentor_dominio", sempre), se("etica_pesquisa", temGente)],
    ["Que problema da comunidade é este e quem já tentou resolver?", "Que iniciativa parecida existe e como se paga?",
      "Que oferta pequena já pode ser testada com 5 pessoas?", "Qual é a oferta, o preço (ou quem financia) e o primeiro cliente?",
      "A primeira entrega real aconteceu? O que custou?", "A conta fecha? Alguém pagaria (ou financiaria) de novo?",
      "Como a iniciativa segue depois do estudo e quem toca?"],
    "Uma entrega real feita a alguém da comunidade, com a conta de quanto custou e quem pagou."),
  ref("evento-comunitario", "Evento comunitário", "geral", "Um encontro presencial ou online que junta gente em torno de um tema.",
    [ob("entrega_enxuta"), ob("conteudo"), ob("operacoes_custos"), se("design", sempre), se("mentor_dominio", sempre)],
    ["Quem deve estar lá e o que leva para casa?", "Que evento parecido já aconteceu e o que funcionou?",
      "Que formato cabe no lugar e no tempo que o grupo tem?", "Qual é a data, o lugar, a programação e quem cuida de quê?",
      "O convite saiu e a lista de tarefas tem dono?", "O ensaio (ou o checklist do dia) passou sem buraco?",
      "Como registrar o que aconteceu e o que as pessoas disseram?"],
    "O evento realizado, com lista de presença e o retorno de quem foi."),
  ref("dataset-aberto", "Dataset aberto", "pesquisa", "Um conjunto de dados organizado e publicado para outros usarem.",
    [ob("metodologo"), ob("estatistico"), ob("back"), ob("editor_abnt"), se("etica_pesquisa", temGente), se("seguranca", dadosPessoais)],
    ["Que pergunta este dado ajuda a responder e quem usaria?", "Que dado parecido já está aberto e o que falta nele?",
      "Que recorte é coletável e ainda útil?", "Qual é o esquema, a fonte e a licença do dado?",
      "A primeira amostra está limpa e documentada?", "Outra pessoa abre o arquivo e entende cada coluna?",
      "Em que repositório ele é publicado e como alguém cita?"],
    "O dataset publicado com dicionário de dados e licença, e uma pessoa de fora conseguiu usar.",
    { decidir: ["Dado pessoal só entra anonimizado e com base legal dita."] }),
];

export const referenciaPorId = (id: string): Referencia | undefined => REFERENCIAS.find((r) => r.id === id);
/** A referência padrão de uma família (a primeira da lista). */
export const referenciaDaFamilia = (d: Dominio): Referencia => REFERENCIAS.find((r) => r.familia === d) ?? REFERENCIAS[0];
