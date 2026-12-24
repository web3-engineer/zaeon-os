/**
 * lib/estudo/exemploExatas — lições de exemplo das áreas de exatas e da engenharia reversa, para testar o palco sem banco nem
 * modelo (/zz-estudo?exatas): cada pergunta tem o visual que a explica, no mesmo formato que o gerador grava. O teste
 * (exemploExatas.test) confere que todo bloco abre, que todo lugar existe e que nenhum nome entrega a resposta.
 */
import type { Arquivo, Estudo, RefArquivo } from "./tipos";

type Q = { pergunta: string; opcoes: string[]; certa: number; porque: string; trecho: string };
type V = { nome: string; lang: string; dados: unknown; ref: RefArquivo };
const T0 = Date.UTC(2026, 11, 24, 12, 0);

const quizMd = (qs: Q[]) => `# Quiz\n\n${qs.map((q, i) => `${i + 1}. ${q.pergunta}\n${q.opcoes.map((o, j) => `   ${"abcd"[j]}) ${o}`).join("\n")}`).join("\n\n")}\n\n<details><summary>Gabarito</summary>\n\n${qs.map((q, i) => `${i + 1}. ${"abcd"[q.certa]} — ${q.porque}`).join("\n")}\n\n</details>\n\n<!-- lugares ${JSON.stringify(qs.map((q) => q.trecho))} -->\n`;
function licao(noId: string, texto: string, qs: Q[], vs: V[]): Arquivo[] {
  const base = { noId, origem: "ia" as const, criadoEm: T0 };
  return [
    { ...base, id: `${noId}-t`, nome: "Lição.md", tipo: "texto", conteudo: texto },
    ...vs.map((v, i): Arquivo => ({ ...base, id: `${noId}-v${i}`, nome: v.nome, tipo: "diagrama", conteudo: `\`\`\`${v.lang}\n${typeof v.dados === "string" ? v.dados : JSON.stringify(v.dados)}\n\`\`\``, ref: v.ref })),
    { ...base, id: `${noId}-q`, nome: "Quiz.md", tipo: "texto", conteudo: quizMd(qs) },
  ];
}

const DERIVADA_Q: Q[] = [
  { pergunta: "Na curva $y = x^2$, o que acontece com a inclinação da tangente quando $x$ sai de 0 e vai para a direita?", opcoes: ["Diminui até zerar", "Aumenta sempre", "Fica igual"], certa: 1, porque: "A derivada é $2x$: quanto maior o $x$, mais inclinada a reta.", trecho: "a reta que toca a curva num ponto só" },
  { pergunta: "Em que ponto a tangente de $y = x^2$ fica deitada?", opcoes: ["Em $x = 0$", "Em $x = 1$", "Em nenhum"], certa: 0, porque: "Ali $2x = 0$: a curva para de descer e começa a subir.", trecho: "A derivada de x ao quadrado é duas vezes x" },
];
const LANCAMENTO_Q: Q[] = [
  { pergunta: "Se a velocidade de lançamento dobra, o alcance…", opcoes: ["Dobra", "Fica quatro vezes maior", "Não muda"], certa: 1, porque: "O alcance cresce com o quadrado da velocidade: $R = v^2\\,\\text{sen}(2\\theta)/g$.", trecho: "O alcance depende do quadrado da velocidade" },
  { pergunta: "No ponto mais alto, qual é a velocidade vertical?", opcoes: ["Zero", "A mesma do começo", "A maior de todas"], certa: 0, porque: "Ela vai caindo 9,8 m/s a cada segundo até zerar, e aí o corpo começa a descer.", trecho: "a gravidade muda só a parte vertical" },
];
const BUSCA_Q: Q[] = [
  { pergunta: "Por que a lista precisa estar em ordem?", opcoes: ["Para o meio dizer em que metade procurar", "Para gastar menos memória", "Porque o Python exige"], certa: 0, porque: "Sem ordem, comparar com o meio não descarta nada.", trecho: "comparar com o item do meio joga metade da lista fora" },
  { pergunta: "Em uma lista de 1.000 itens, quantas comparações são precisas, no máximo?", opcoes: ["Perto de 10", "Perto de 500", "1.000"], certa: 0, porque: "$\\log_2 1000 \\approx 10$: cada comparação corta a lista ao meio.", trecho: "o número de passos cresce muito devagar" },
];
const REVERSA_Q: Q[] = [
  { pergunta: "No Ghidra, qual é o caminho mais curto até a função que confere a senha?", opcoes: ["Ler o programa desde a primeira linha", "Partir do texto da mensagem e ver quem o usa", "Procurar pela maior função"], certa: 1, porque: "A mensagem é única no programa; a referência cruzada leva direto a quem decide mostrá-la.", trecho: "clique com o direito e peça as referências" },
];

const arquivos: Arquivo[] = [
  ...licao("x-mat", `## A inclinação num ponto

Numa reta, a inclinação é a mesma em todo lugar. Numa curva ela muda a cada ponto. Para medir a inclinação num ponto da curva, usamos **a reta que toca a curva num ponto só**, a *tangente*.

## A derivada

**A derivada de x ao quadrado é duas vezes x**: em cada ponto, ela diz a inclinação da tangente ali.

$$f(x) = x^2 \\quad\\Rightarrow\\quad f'(x) = 2x$$

## Resolver com a derivada

Queremos o retângulo de maior área com 20 m de cerca. **Escreva a área com uma letra só**, derive e iguale a zero.`, DERIVADA_Q, [
    { nome: "A tangente na curva", lang: "simulacao", ref: { trecho: "a reta que toca a curva num ponto só", perguntas: [DERIVADA_Q[0].pergunta] }, dados: { x: { rotulo: "x", faixa: [-3, 3] }, y: { rotulo: "y", faixa: [-4, 9] }, parametros: [{ nome: "a", rotulo: "Ponto onde a reta toca", min: -2.5, max: 2.5, valor: 0.5 }], curvas: [{ expr: "x^2", rotulo: "Curva" }, { expr: "a^2 + 2a*(x-a)", rotulo: "Tangente" }] } },
    { nome: "A curva e a derivada", lang: "grafico", ref: { trecho: "A derivada de x ao quadrado é duas vezes x", perguntas: [DERIVADA_Q[1].pergunta] }, dados: { funcoes: [{ expr: "x^2", rotulo: "f" }, { expr: "2x", rotulo: "f'" }], x: [-3, 3], y: [-6, 9] } },
    { nome: "A conta da cerca", lang: "passos", ref: { trecho: "Escreva a área com uma letra só" }, dados: [{ passo: 1, latex: "2x + 2y = 20 \\Rightarrow y = 10 - x", explicacao: "A cerca dá a volta inteira." }, { passo: 2, latex: "A(x) = x(10 - x) = 10x - x^2", explicacao: "A área com uma letra só." }, { passo: 3, latex: "A'(x) = 10 - 2x = 0 \\Rightarrow x = 5", explicacao: "Onde a área para de crescer." }, { passo: 4, latex: "A(5) = 25\\ \\text{m}^2", explicacao: "O quadrado de lado 5 ganha." }] },
  ]),
  ...licao("x-fis", `## Dois movimentos ao mesmo tempo

Uma bola chutada anda para a frente e, ao mesmo tempo, sobe e desce. Para a frente a velocidade não muda. Na outra direção, **a gravidade muda só a parte vertical**: tira 9,8 m/s a cada segundo.

## Até onde ela vai

**O alcance depende do quadrado da velocidade** e do ângulo:

$$R = \\frac{v^2\\,\\text{sen}(2\\theta)}{g}$$

Com 20 m/s e 45°, $R = 400/9{,}8 \\approx 41$ m.`, LANCAMENTO_Q, [
    { nome: "A trajetória da bola", lang: "simulacao", ref: { trecho: "Uma bola chutada anda para a frente", perguntas: [LANCAMENTO_Q[0].pergunta] }, dados: { x: { rotulo: "Distância", unidade: "m", faixa: [0, 65] }, y: { rotulo: "Altura", unidade: "m", faixa: [0, 25] }, parametros: [{ nome: "v", rotulo: "Velocidade", unidade: "m/s", min: 5, max: 25, valor: 12 }, { nome: "a", rotulo: "Ângulo", unidade: "°", min: 15, max: 75, valor: 45 }], curvas: [{ expr: "x*tan(a*pi/180) - 9.8*x^2/(2*v^2*cos(a*pi/180)^2)", rotulo: "Altura" }] } },
    { nome: "A velocidade para cima", lang: "simulacao", ref: { perguntas: [LANCAMENTO_Q[1].pergunta] }, dados: { x: { rotulo: "Tempo", unidade: "s", faixa: [0, 3] }, y: { rotulo: "Velocidade vertical", unidade: "m/s", faixa: [-20, 20] }, parametros: [{ nome: "v", rotulo: "Velocidade vertical no começo", unidade: "m/s", min: 5, max: 18, valor: 14 }], curvas: [{ expr: "v - 9.8*x", rotulo: "Velocidade" }] } },
  ]),
  ...licao("x-cod", `## A ideia

Procurar um nome numa lista telefônica não pede ler tudo: abra no meio. Se a lista está em ordem, **comparar com o item do meio joga metade da lista fora**.

## O tamanho do ganho

Como a lista cai pela metade a cada comparação, **o número de passos cresce muito devagar**: dobrar a lista custa só um passo a mais.`, BUSCA_Q, [
    { nome: "O código, parte por parte", lang: "codigo-passos", ref: { trecho: "Se a lista está em ordem", perguntas: [BUSCA_Q[0].pergunta] }, dados: { lang: "python", codigo: "def busca(lista, alvo):\n    ini, fim = 0, len(lista) - 1\n    while ini <= fim:\n        meio = (ini + fim) // 2\n        if lista[meio] == alvo:\n            return meio\n        if lista[meio] < alvo:\n            ini = meio + 1\n        else:\n            fim = meio - 1\n    return -1", passos: [{ linhas: [1, 2], explica: "Começa olhando a lista inteira: do primeiro ao último item." }, { linhas: [3, 4], explica: "Enquanto sobra algo para olhar, vai ao item do meio." }, { linhas: [5, 6], explica: "Achou: devolve a posição." }, { linhas: [7, 10], explica: "Não achou: fica só com o lado onde o alvo pode estar." }, { linhas: [11], explica: "A parte a olhar acabou: o alvo não está na lista." }] } },
    { nome: "Passos por tamanho da lista", lang: "grafico", ref: { trecho: "o número de passos cresce muito devagar", perguntas: [BUSCA_Q[1].pergunta] }, dados: { funcoes: [{ expr: "log2(x)", rotulo: "pela metade" }, { expr: "x", rotulo: "um por um" }], x: [1, 64], y: [0, 64] } },
  ]),
  ...licao("x-rev", `## O alvo

Este é um crackme de estudo: um programa nosso, feito para treinar. O objetivo é achar onde ele decide se a senha está certa. Antes do Ghidra, rode \`file\` e \`strings\` e anote o que aparece.

## No Ghidra

Crie o projeto, importe o binário e aceite a análise. Em *Window › Defined Strings*, ache "Senha errada", **clique com o direito e peça as referências** (*References › Show References to Address*). O Ghidra abre a função que usa o texto.

## Ler a decisão

No *Decompile*, renomeie o que você já entendeu (tecla L). **A comparação seguida do desvio** é o ponto da decisão. Anote como *observado* o que está no código, e como *suposição* o que você ainda não testou.`, REVERSA_Q, [
    { nome: "O caminho do trabalho", lang: "mermaid", ref: { trecho: "O objetivo é achar onde ele decide" }, dados: "flowchart TD\n  n0[\"file e strings\"]\n  n1[\"Importar no Ghidra\"]\n  n2[\"Achar o texto\"]\n  n3[\"Função que decide\"]\n  n4[\"Confirmar no GDB\"]\n  n0 --> n1\n  n1 --> n2\n  n2 --> n3\n  n3 --> n4" },
    { nome: "A decisão em assembly", lang: "codigo-passos", ref: { trecho: "A comparação seguida do desvio" }, dados: { lang: "asm", codigo: "CALL  strcmp\nTEST  EAX, EAX\nJNZ   LAB_errada\nLEA   RDI, [s_Acesso_liberado]\nCALL  puts", passos: [{ linhas: [1], explica: "Compara o que a pessoa digitou com o esperado. O resultado fica em EAX." }, { linhas: [2, 3], explica: "Zero quer dizer iguais. Se não for zero, pula para a mensagem de erro." }, { linhas: [4, 5], explica: "Só chega aqui quem não pulou: é o caminho da senha certa." }] } },
  ]),
];

const lic = (id: string, titulo: string) => ({ id, tipo: "licao" as const, titulo, filhos: [] });
export const ESTUDO_EXATAS: Estudo = {
  id: "e-exatas", titulo: "Exatas e engenharia reversa", rev: 0, status: "rascunho", arquivos,
  arvore: [
    { id: "xm1", tipo: "modulo", titulo: "Exatas", filhos: [lic("x-mat", "Derivada"), lic("x-fis", "Lançamento oblíquo")] },
    { id: "xm2", tipo: "modulo", titulo: "Computação", filhos: [lic("x-cod", "Busca binária"), lic("x-rev", "Engenharia reversa com Ghidra")] },
  ],
};
