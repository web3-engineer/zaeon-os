/**
 * lib/estudo/exemploLed — o estudo de mentira da MONTAGEM de eletrônica, só para a prévia (/zz-estudo?led): uma lição que
 * monta um semáforo simples com Arduino. O formato é o que o gerador grava: o texto, o quiz e o visual com ref.kind
 * "montagem" (lib/montagem). A montagem passa pela mesma validação do gerador (o teste confere).
 */
import type { DadosDaMontagem } from "@/lib/montagem/tipos";
import type { Arquivo, Estudo } from "./tipos";

const T0 = Date.UTC(2026, 11, 30, 15, 0);

/** como a IA escreveria (lib/montagem/validar transforma nisto: cores de fio em tinta, nomes das peças) */
export const BANCADA_DO_LED: DadosDaMontagem = {
  pecas: [
    { id: "uno", tipo: "arduino-uno", nome: "Arduino Uno" },
    { id: "r1", tipo: "resistor", nome: "Resistor", valor: 220 },
    { id: "led1", tipo: "led", nome: "LED vermelho", cor: "red" },
    { id: "r2", tipo: "resistor", nome: "Resistor", valor: 220 },
    { id: "led2", tipo: "led", nome: "LED verde", cor: "green" },
    { id: "btn", tipo: "botao", nome: "Botão" },
  ],
  ligacoes: [
    { de: "uno:13", para: "r1:1", cor: "#f2c744" }, { de: "r1:2", para: "led1:A", cor: "#f2c744" }, { de: "led1:C", para: "uno:GND.1", cor: "#3a3f47" },
    { de: "uno:12", para: "r2:1", cor: "#3fb950" }, { de: "r2:2", para: "led2:A", cor: "#3fb950" }, { de: "led2:C", para: "uno:GND.1", cor: "#3a3f47" },
    { de: "uno:2", para: "btn:1.l", cor: "#4c9aff" }, { de: "btn:2.l", para: "uno:GND.2", cor: "#3a3f47" },
  ],
  explica: "Passe o mouse numa peça para ver só os fios dela.",
  passos: [
    { trecho: "o pino 13 passa por um resistor de 220 ohms", pecas: ["uno", "r1", "led1"] },
    { trecho: "O LED verde repete a ligação no pino 12", pecas: ["uno", "r2", "led2"] },
    { trecho: "O botão liga o pino 2 ao terra", pecas: ["uno", "btn"] },
  ],
};

const TEXTO = `## O que vamos montar

Um semáforo de pedestre em miniatura: dois LEDs, um vermelho e um verde, e um botão. O Arduino Uno decide qual LED acende. Antes de ligar qualquer fio, olhe a bancada inteira: a placa embaixo e as peças em cima.

## O LED vermelho

Um LED queima se receber corrente demais. Por isso a saída do Arduino nunca vai direto nele: o pino 13 passa por um resistor de 220 ohms e só então chega ao anodo, a perna longa do LED. O catodo, a perna curta, volta para o terra (GND).

## O LED verde

O LED verde repete a ligação no pino 12, com o seu próprio resistor. Cada LED tem o seu resistor: dividir um só entre os dois faz o brilho mudar quando os dois acendem.

## O botão

O botão liga o pino 2 ao terra quando é apertado. No programa, o pino 2 usa o resistor interno da placa (INPUT_PULLUP): solto, o pino lê nível alto; apertado, lê nível baixo.

## O programa

\`\`\`cpp
void setup() {
  pinMode(13, OUTPUT);
  pinMode(12, OUTPUT);
  pinMode(2, INPUT_PULLUP);
}

void loop() {
  bool apertado = digitalRead(2) == LOW;
  digitalWrite(13, apertado ? LOW : HIGH);
  digitalWrite(12, apertado ? HIGH : LOW);
}
\`\`\`
`;

const QUIZ = `# Quiz

1. Por que há um resistor entre o pino 13 e o LED?
   a) Para o LED piscar mais rápido
   b) Para limitar a corrente e o LED não queimar
   c) Para aumentar a tensão
   d) Para o LED mudar de cor

2. Com INPUT_PULLUP, o que o pino 2 lê com o botão apertado?
   a) Nível alto
   b) Nível baixo
   c) Um valor analógico
   d) Nada

<details><summary>Gabarito</summary>

1. b — Sem o resistor a corrente passa do que o LED aguenta.
2. b — Apertado, o botão liga o pino ao terra.

</details>
<!-- lugares ["a perna curta, volta para o terra","apertado, lê nível baixo"] -->
`;

const arquivos: Arquivo[] = [
  { id: "m-v1", noId: "m11", nome: "A bancada", tipo: "imagem", origem: "ia", criadoEm: T0, conteudo: JSON.stringify(BANCADA_DO_LED), ref: { kind: "montagem" } },
  { id: "m-t", noId: "m11", nome: "Semáforo com botão.md", tipo: "texto", origem: "ia", criadoEm: T0 + 1, conteudo: TEXTO },
  { id: "m-q", noId: "m11", nome: "Semáforo com botão - Quiz.md", tipo: "texto", origem: "ia", criadoEm: T0 + 2, conteudo: QUIZ },
];

export const ESTUDO_LED: Estudo = {
  id: "e-led", titulo: "Arduino na prática", rev: 0, status: "rascunho",
  arvore: [{ id: "mm1", tipo: "modulo", titulo: "Primeiras montagens", filhos: [
    { id: "m11", tipo: "licao", titulo: "Semáforo com botão", revisao: "pendente", filhos: [] },
    { id: "m12", tipo: "licao", titulo: "Ler um sensor", revisao: "pendente", filhos: [] },
  ] }],
  arquivos,
};
