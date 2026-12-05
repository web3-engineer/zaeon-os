"use client";
/**
 * Prévia do estudo coletivo (sem login, sem rede): a sala com dados de exemplo e uma API falsa. Usada em /zz-coletivo e
 * nos testes de componente. Nada aqui fala com o servidor.
 */
import type { SalaDTO } from "@/lib/coletivo/server";
import type { Bloco } from "@/lib/coletivo/quadro";
import type { ApiColetivo } from "./api";
import type { SalaAoVivo } from "./useSalaAoVivo";
import { P } from "./estilo";

export const SALA_EXEMPLO: SalaDTO = {
  id: "previa", titulo: "Cálculo 1", topico: "Cálculo 1", topicSlug: "calculo-1", canalId: "canal-previa", souDono: true, euId: "u1",
  eu: {
    temas: [
      { id: "n1", title: "Funções", summary: "o que é uma função e como ler um gráfico", level: 1, prereqs: [], mastery: 1, status: "validado" },
      { id: "n2", title: "Limites", summary: "para onde f(x) vai quando x se aproxima de um ponto", level: 2, prereqs: ["n1"], mastery: 0.85, status: "pronto_pro_teste" },
    ],
    aFrente: 4,
  },
  turma: [
    { id: "u1", nome: "Você", avatar: null, dono: true, temas: [{ id: "n1", status: "validado" }, { id: "n2", status: "pronto_pro_teste" }] },
    { id: "u2", nome: "Giulia", avatar: null, dono: false, temas: [{ id: "n1", status: "validado" }, { id: "n2", status: "aprovado" }, { id: "n3", status: "liberado" }] },
    { id: "u3", nome: "Caio", avatar: null, dono: false, temas: [{ id: "n1", status: "liberado" }] },
  ],
  tarefas: [{
    id: "t1", nodeId: "n1", tipo: "coletivo", status: "aguardando", participantes: ["u2", "u3"], prontos: ["u2"],
    total: 0, respondidas: 0, notas: [], comentarios: [], daVez: null,
  }],
};

const BLOCOS: Bloco[] = [
  { id: "b1", tipo: "resumo", titulo: "O que é um limite", largura: 3, texto: "O limite descreve para onde os valores de f(x) vão quando x chega perto de um ponto a — mesmo que f(a) nem exista. É a base de derivadas e integrais." },
  { id: "b2", tipo: "conceitos", titulo: "Conceitos", largura: 1, itens: ["Limite lateral — chegar pela esquerda ou pela direita", "Indeterminação — 0/0 pede outra conta", "Continuidade — limite igual ao valor"] },
  { id: "b3", tipo: "exemplo", titulo: "Exemplo", largura: 2, texto: "f(x) = (x² − 1)/(x − 1) não existe em x = 1, mas simplificando para x + 1 vemos que o limite é 2." },
  { id: "b4", tipo: "exercicio", titulo: "Tente", largura: 2, pergunta: "Quanto vale o limite de (x² − 4)/(x − 2) quando x → 2?", resposta: "4: fatorando, (x − 2)(x + 2)/(x − 2) = x + 2, que vale 4 em x = 2." },
  { id: "b5", tipo: "buscar", titulo: "Pra procurar", largura: 1, termos: ["limite de uma função cálculo 1"] },
];

export const apiPrevia: ApiColetivo = {
  async quadro() {
    return { blocos: BLOCOS, gerado: true, daTurma: [{ id: "d1", tipo: "nota", conteudo: "Isso cai na prova! Treinem fatorar.", largura: 1, autor: "Giulia", meu: false }] };
  },
  async acrescentar() { return true; },
  async comecarTeste() {
    return { teste: { id: "ti", nodeId: "n2", tipo: "individual", status: "em_andamento", participantes: ["u1"], prontos: [], total: 3, respondidas: 0, notas: [], comentarios: [], daVez: { indice: 0, texto: "Explique com suas palavras por que o limite pode existir mesmo quando f(a) não existe.", paraId: "u1" } } };
  },
  async responder() { return { erro: "Na prévia o teste não corrige." }; },
  async convite() { return "https://zaeon.com.br/coletivo/previa?convite=exemplo"; },
};

export function ChatPrevia({ tema }: { tema: string }) {
  return (
    <div className="space-y-4 p-6 text-[14px] leading-relaxed" style={{ color: P.tinta }}>
      <div className="flex justify-end"><p className="max-w-[80%] rounded-[14px] px-3 py-2" style={{ background: "#eef2fb" }}>Acho que limite é o valor da função no ponto, certo?</p></div>
      <p className="max-w-[92%]">Quase! Pense em f(x) = (x² − 1)/(x − 1): em x = 1 ela nem existe. O que acontece com os valores quando x chega <strong>bem perto</strong> de 1? Tente calcular para x = 0,9 e 1,1.</p>
      <p className="text-[12px] underline" style={{ color: P.suave }}>Fixar no quadro</p>
      <p className="text-center text-[12px]" style={{ color: P.suave }}>(prévia: a conversa de verdade é com a Aura sobre {tema})</p>
    </div>
  );
}

export function TurmaPrevia() {
  return (
    <div className="flex-1 space-y-2 p-3 text-[13px]" style={{ color: P.tinta }}>
      <p><strong>Examiner:</strong> Teste coletivo de <strong>Funções</strong>: Giulia e Caio dominaram o tema. Quando estiverem aqui, cada um escreva <strong>pronto</strong>.</p>
      <p><strong>Giulia:</strong> pronto</p>
      <p style={{ color: P.suave }}>Examiner: Anotado, Giulia. Falta Caio escrever <strong>pronto</strong>.</p>
    </div>
  );
}

/** a roda da turma na prévia: Giulia falando no áudio, um balão dela e um do Examiner */
export const VIVO_PREVIA: SalaAoVivo = {
  aoVivo: true,
  online: new Set(["u1", "u2"]),
  baloes: {
    u2: { texto: "Gente, o limite de 1/x quando x→0 não existe, né? Pela esquerda vai pra −∞.", ate: Number.MAX_SAFE_INTEGER, nome: "Giulia" },
    "agente:examiner": { texto: "Teste coletivo de Funções: escrevam pronto quando estiverem aqui.", ate: Number.MAX_SAFE_INTEGER, nome: "Examiner" },
  },
  voz: { naVoz: ["u2"], mic: ["u2"] },
  euNaVoz: true,
  meuMic: false,
  entrandoNoAudio: false,
  erroVoz: null,
  audios: {},
  async falar() { return true; },
  async entrarAudio() { /* prévia */ },
  sairAudio() { /* prévia */ },
  async alternarMic() { /* prévia */ },
};
