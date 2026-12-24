/**
 * lib/estudo/exemplo — um estudo de mentira (Anatomia) SÓ para a prévia /zz-estudo (SalaEstudo com a prop `estudo`).
 * Sem banco, sem login. A sala de verdade (SalaEstudo com `estudoId`) lê do servidor e não usa nada daqui.
 */
import type { Arquivo, Estudo } from "./tipos";

const T0 = Date.UTC(2026, 10, 27, 13, 0);
const min = (m: number) => T0 + m * 60_000;

const CRANIO_SVG = `<svg viewBox="0 0 320 220" xmlns="http://www.w3.org/2000/svg" fill="none" stroke="#7fe0ff" stroke-width="1.6">
  <ellipse cx="160" cy="100" rx="96" ry="78"/>
  <path d="M100 150 q60 40 120 0" /><path d="M120 168 v22 h80 v-22"/>
  <circle cx="126" cy="112" r="17"/><circle cx="194" cy="112" r="17"/>
  <path d="M160 126 l-9 20 h18 z"/>
  <path d="M160 22 c-6 30 6 50 0 78" stroke-dasharray="4 4" stroke="#ffd36b"/>
  <path d="M86 70 c28 6 52 4 74 -6" stroke-dasharray="4 4" stroke="#ffd36b"/>
  <text x="168" y="40" fill="#ffd36b" stroke="none" font-size="10">sutura sagital</text>
  <text x="44" y="64" fill="#ffd36b" stroke="none" font-size="10">sutura coronal</text>
</svg>`;

/** uma estrutura do atlas em 3D (a sala isola pelo id do conceito) */
const em3D = (id: string, noId: string, m: number, conceito: string, nome: string, explicacao: string): Arquivo => ({
  id, noId, nome: `${nome.toLowerCase()}-3d`, tipo: "imagem", origem: "chat", criadoEm: min(m), ref: { studio: "exemplo", kind: "anatomia" },
  conteudo: JSON.stringify({ conceito: { id: conceito }, nomeNaTela: nome, explicacao }),
});

const arquivos: Arquivo[] = [
  {
    id: "a1", noId: "l11", nome: "resumo.md", tipo: "texto", origem: "chat", criadoEm: min(2),
    conteudo: `## Crânio: o que guardar

O crânio tem **22 ossos**: 8 formam o *neurocrânio* (a caixa que protege o encéfalo) e 14 formam a face.

- **Frontal**, **occipital**, **esfenoide** e **etmoide** são ímpares.
- **Parietais** e **temporais** vêm em pares.
- Os ossos do neurocrânio se unem por **suturas**, articulações fibrosas que quase não se movem no adulto.

No recém-nascido as suturas ainda não fecharam: os espaços entre elas são as **fontanelas** ("moleiras"). A anterior fecha por volta dos 18 meses.`,
  },
  {
    id: "a2", noId: "l11", nome: "suturas.diagrama", tipo: "diagrama", origem: "chat", criadoEm: min(9),
    conteudo: "```mermaid\nflowchart LR\n  F[Frontal] -- coronal --> P[Parietais]\n  P -- sagital --> P\n  P -- lambdoide --> O[Occipital]\n  P -- escamosa --> T[Temporais]\n```",
  },
  em3D("a8", "l11", 1, "FMA46565", "Crânio", "São 22 ossos: 8 guardam o encéfalo e 14 formam a face. Separe as partes e toque em cada uma."),
  em3D("a9", "l12", 39, "FMA13478", "Coluna vertebral", "As vértebras e os discos entre elas, do pescoço ao sacro. Separe as partes para ver cada uma."),
  em3D("a10", "l13", 50, "FMA7187", "Membro inferior", "Do quadril ao pé: fêmur, patela, tíbia, fíbula e os ossos do pé."),
  {
    id: "a11", noId: "l13", nome: "resumo.md", tipo: "texto", origem: "chat", criadoEm: min(51),
    conteudo: "## Um osso só, depois dois\n\nNa coxa há **um** osso, o fêmur, o mais longo do corpo. Na perna há **dois**: a **tíbia**, na frente, que carrega o peso, e a **fíbula**, fina e do lado de fora, que ajuda a firmar o tornozelo.\n\nA **patela** fica dentro do tendão do quadríceps e protege a frente do joelho.",
  },
  em3D("a12", "l22", 95, "FMA50801", "Encéfalo", "Os giros do cérebro por fora; o tálamo, o hipocampo e os núcleos da base por dentro. Separe para ver o que fica escondido."),
  {
    id: "a13", noId: "l22", nome: "resumo.md", tipo: "texto", origem: "chat", criadoEm: min(96),
    conteudo: "## O que cada parte faz\n\nO **giro pré-central** comanda os movimentos, e o **pós-central**, logo atrás, recebe o tato. O **cerebelo** acerta o equilíbrio e a precisão. O **hipocampo**, bem no meio, ajuda a formar memórias novas.\n\nO **bulbo** controla a respiração e os batimentos. Por isso uma lesão pequena nele pode ser grave.",
  },
  em3D("a14", "l31", 100, "FMA22429", "Quadríceps", "O grande músculo da frente da coxa. As quatro partes dele se juntam para esticar o joelho."),
  {
    id: "a15", noId: "l31", nome: "resumo.md", tipo: "texto", origem: "chat", criadoEm: min(101),
    conteudo: "## Três tipos\n\nO **esquelético**, como o quadríceps, prende-se aos ossos e obedece à vontade. O **cardíaco** só existe no coração e bate sozinho. O **liso** fica na parede dos órgãos e dos vasos, e também trabalha sem a gente mandar.",
  },
  { id: "a3", noId: "p11", nome: "cranio-vista-lateral.svg", tipo: "imagem", origem: "chat", criadoEm: min(14), conteudo: CRANIO_SVG },
  {
    id: "a4", noId: "l12", nome: "aula-coluna", tipo: "aula", origem: "chat", criadoEm: min(40),
    conteudo: `## A coluna em 4 regiões
33 vértebras: 7 cervicais, 12 torácicas, 5 lombares, o sacro (5 fundidas) e o cóccix (4 fundidas).
---
## Por que a lombar é maior
Ela carrega o peso de tudo que está acima. Corpo vertebral largo, processo espinhoso curto e grosso.
---
## As curvaturas
Lordose cervical e lombar, cifose torácica e sacral. Elas distribuem a carga como uma mola.`,
  },
  {
    id: "a5", noId: "l21", nome: "arco-reflexo.diagrama", tipo: "diagrama", origem: "chat", criadoEm: min(70),
    conteudo: "```mermaid\nflowchart LR\n  R[Receptor] --> A[Neurônio aferente] --> M[Medula] --> E[Neurônio eferente] --> Ef[Músculo]\n```",
  },
  {
    id: "a6", noId: "p21", nome: "potencial.py", tipo: "codigo", lang: "python", origem: "chat", criadoEm: min(82),
    conteudo: "```python\n# o potencial de repouso pela equação de Nernst (K+ a 37 °C)\nimport math\nR, T, F = 8.314, 310.15, 96485\nk_fora, k_dentro = 5, 140  # mM\nE = (R * T / F) * math.log(k_fora / k_dentro)\nprint(f\"E_K = {E * 1000:.1f} mV\")  # ≈ -89 mV\n```",
  },
  {
    id: "a7", noId: "l21", nome: "anotacoes.md", tipo: "texto", origem: "voce", criadoEm: min(90),
    conteudo: "Perguntar pro professor: o reflexo patelar tem interneurônio ou é monossináptico?",
  },
];

export const ESTUDO_EXEMPLO: Estudo = {
  id: "e-anatomia",
  titulo: "Anatomia humana",
  rev: 0,
  status: "rascunho",
  arvore: [
    {
      id: "m1", tipo: "modulo", titulo: "Sistema esquelético", filhos: [
        { id: "l11", tipo: "licao", titulo: "Crânio", revisao: "professor", filhos: [{ id: "p11", tipo: "pasta", titulo: "imagens", filhos: [] }] },
        { id: "l12", tipo: "licao", titulo: "Coluna vertebral", revisao: "agentes", filhos: [] },
        { id: "l13", tipo: "licao", titulo: "Membros", revisao: "pendente", filhos: [] },
      ],
    },
    {
      id: "m2", tipo: "modulo", titulo: "Sistema nervoso", filhos: [
        { id: "l21", tipo: "licao", titulo: "Neurônio e reflexo", revisao: "pendente", filhos: [{ id: "p21", tipo: "pasta", titulo: "simulações", filhos: [] }] },
        { id: "l22", tipo: "licao", titulo: "Encéfalo", revisao: "pendente", filhos: [] },
      ],
    },
    { id: "m3", tipo: "modulo", titulo: "Sistema muscular", filhos: [{ id: "l31", tipo: "licao", titulo: "Tipos de músculo", revisao: "pendente", filhos: [] }] },
  ],
  arquivos,
};

/** o que a conversa "gera" na prévia, por palavra do pedido (o chat de verdade entra depois) */
export function respostaDeMentira(pedido: string, noId: string, agora: number): { texto: string; arquivo: Arquivo } {
  const p = pedido.toLowerCase(), id = `n${agora}`;
  if (/diagrama|fluxo|mapa/.test(p)) {
    return {
      texto: "Fiz o diagrama e guardei na lição.",
      arquivo: { id, noId, nome: "novo.diagrama", tipo: "diagrama", origem: "chat", criadoEm: agora,
        conteudo: "```mermaid\nflowchart TD\n  S[Sinapse] --> N[Neurotransmissor] --> Rc[Receptor] --> Rs[Resposta]\n```" },
    };
  }
  if (/código|codigo|python|simula/.test(p)) {
    return {
      texto: "Escrevi a simulação e guardei na lição.",
      arquivo: { id, noId, nome: "simulacao.py", tipo: "codigo", lang: "python", origem: "chat", criadoEm: agora,
        conteudo: "```python\nfor t in range(5):\n    print(t, 'ms')\n```" },
    };
  }
  return {
    texto: "Resumi e guardei na lição.",
    arquivo: { id, noId, nome: "resumo-novo.md", tipo: "texto", origem: "chat", criadoEm: agora,
      conteudo: `## ${pedido.slice(0, 60)}\n\nUm resumo curto do que conversamos, salvo automaticamente nesta lição.` },
  };
}
