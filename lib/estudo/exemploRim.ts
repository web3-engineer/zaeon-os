/**
 * lib/estudo/exemploRim — o estudo de mentira da ILUSTRAÇÃO VIVA, só para a prévia (/zz-estudo?rim): uma lição sobre o rim
 * com o desenho do acervo em 4 camadas (lib/ilustracao). O formato é o que o gerador grava: o texto, o quiz e o visual
 * com ref.kind "ilustracao". Os números são os do NIDDK (Your Kidneys & How They Work), as fontes do próprio desenho.
 */
import type { DadosDaIlustracao } from "@/lib/ilustracao/tipos";
import type { Arquivo, Estudo } from "./tipos";

const T0 = Date.UTC(2026, 11, 30, 13, 0);

const DESENHO: DadosDaIlustracao = {
  chave: "rim", nome: "O rim por dentro", camadas: 4,
  pecas: [{ id: "rind", nome: "Córtex" }, { id: "core", nome: "Pirâmides" }, { id: "way-out", nome: "Pelve renal" }, { id: "artery", nome: "Artéria renal" }, { id: "vein", nome: "Veia renal" }],
  momentos: [
    { trecho: "pela artéria renal", estado: { corte: 1, foco: "artery", destaque: "artery" } },
    { trecho: "cerca de um milhão de unidades", camada: 2, estado: { corte: 1, foco: "rind" } },
    { trecho: "gota a gota na pelve renal", camada: 3, estado: { corte: 1, foco: "way-out", destaque: "way-out" } },
  ],
};

const TEXTO = `## O que o rim faz

Cada rim é do tamanho de um punho e fica de um lado da coluna, logo abaixo das costelas. Ele é o filtro do sangue: tira o que sobra, devolve o que o corpo ainda usa e manda o resto embora como urina. Olhe o rim por fora antes de abrir: o formato de feijão e a entrada dos vasos no lado de dentro.

## O sangue entra

O sangue chega com pressão pela artéria renal, que se divide em ramos cada vez mais finos até alcançar a camada de fora, o córtex. Quase um quarto do sangue que o coração bombeia passa pelos rins a cada minuto.

## Onde o sangue é filtrado

No córtex ficam os filtros. Cada rim tem cerca de um milhão de unidades de filtragem, os néfrons. Em cada uma, um novelo de vasos finos deixa passar água e moléculas pequenas e segura as células do sangue e as proteínas grandes.

## O que volta e o que sai

O filtrado desce por tubos que atravessam as pirâmides. No caminho, quase toda a água e o que ainda serve voltam para o sangue, que sai pela veia renal. O que sobra é a urina.

## A saída

A urina pinga gota a gota na pelve renal, o funil no meio do rim, e segue pelo ureter até a bexiga. De cerca de 150 litros de sangue filtrados por dia, saem de 1 a 2 litros de urina.
`;

const QUIZ = `# Quiz

1. Em que parte do rim o sangue é filtrado?
   a) Na pelve renal
   b) No córtex
   c) No ureter
   d) Na veia renal

2. Para onde vai a maior parte da água filtrada?
   a) Sai como urina
   b) Fica guardada nas pirâmides
   c) Volta para o sangue
   d) Vai para a bexiga

<details><summary>Gabarito</summary>

1. b — Os néfrons, com seus novelos de vasos, ficam na camada de fora.
2. c — De cerca de 150 litros filtrados por dia, só 1 a 2 litros viram urina.

</details>
<!-- lugares ["cerca de um milh\\u00e3o de unidades de filtragem","que sai pela veia renal"] -->
`;

const arquivos: Arquivo[] = [
  { id: "r-v1", noId: "r11", nome: "O rim por dentro", tipo: "imagem", origem: "ia", criadoEm: T0, conteudo: JSON.stringify(DESENHO), ref: { kind: "ilustracao" } },
  { id: "r-t", noId: "r11", nome: "O rim.md", tipo: "texto", origem: "ia", criadoEm: T0 + 1, conteudo: TEXTO },
  { id: "r-q", noId: "r11", nome: "O rim - Quiz.md", tipo: "texto", origem: "ia", criadoEm: T0 + 2, conteudo: QUIZ },
];

export const ESTUDO_RIM: Estudo = {
  id: "e-rim", titulo: "Sistema urinário", rev: 0, status: "rascunho",
  arvore: [{ id: "rm1", tipo: "modulo", titulo: "Fundamento", filhos: [
    { id: "r11", tipo: "licao", titulo: "O rim", revisao: "pendente", filhos: [] },
    { id: "r12", tipo: "licao", titulo: "Bexiga e uretra", revisao: "pendente", filhos: [] },
  ] }],
  arquivos,
};
