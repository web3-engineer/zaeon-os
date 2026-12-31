"use client";
// PRÉVIA LOCAL do ESTUDO como artefato (dados de mentira, sem login nem banco) — pra definir o visual.
// Dentro de uma sidebar do laboratório simulada; ?fases abre um estudo com o tamanho dos gerados e ?exatas, as lições de
// matemática, física, código e engenharia reversa (o visual acompanhando cada pergunta); ?coracao, o modelo 3D sob medida.
import { useEffect, useRef, useState } from "react";
import { ClipboardList, GraduationCap } from "lucide-react";
import SkinDoLab from "@/components/skins/SkinDoLab";
import SalaEstudo from "@/components/estudo/SalaEstudo";
import SidebarLabSimulada, { SIDEBAR_ABERTA, SIDEBAR_FECHADA } from "@/components/estudo/SidebarLabSimulada";
import { ESTUDO_EXEMPLO } from "@/lib/estudo/exemplo";
import { ESTUDO_EXATAS } from "@/lib/estudo/exemploExatas";
import { ESTUDO_RIM } from "@/lib/estudo/exemploRim";
import { ESTUDO_LED } from "@/lib/estudo/exemploLed";
import { ESTUDO_CORACAO } from "@/lib/estudo/exemploCoracao";
import { C } from "@/components/estudo/estilo";
import type { ChatDaSala } from "@/components/estudo/useChatDaSala";
import { abrirJanela, alternarJanela, fecharJanela, minimizarJanela, type Janela } from "@/lib/estudo/janelas";

// o chat direto com gente de mentira (a conversa de verdade precisa de login: aqui ela é de exemplo, só na memória)
const GENTE = [
  { userId: "b".repeat(24), nome: "Giulia", imagem: null, papel: "editor" as const },
  { userId: "c".repeat(24), nome: "Bia Souza", imagem: null, papel: "leitor" as const },
  { userId: "d".repeat(24), nome: "Caio", imagem: null, papel: "leitor" as const },
];
const naoFaz = () => undefined;
const COMECO: Record<string, string[]> = {
  [GENTE[0].userId]: ["Oi! Você já viu o crânio em 3D?", "Dá para separar os ossos e tocar em cada um."],
  [GENTE[1].userId]: ["Travei na pergunta das suturas.", "Me ajuda depois?"],
};
const RESPOSTAS = ["Boa! Vou olhar agora.", "Entendi, valeu!", "Bora fazer essa lição junto?"];
function ConversaDeExemplo({ userId }: { userId: string }) {
  const [msgs, setMsgs] = useState(() => (COMECO[userId] ?? ["Oi!"]).map((texto) => ({ minha: false, texto })));
  const [texto, setTexto] = useState("");
  const fim = useRef<HTMLDivElement>(null), vez = useRef(0), espera = useRef<ReturnType<typeof setTimeout>>();
  useEffect(() => { fim.current?.scrollIntoView?.({ block: "nearest" }); }, [msgs]);
  useEffect(() => () => clearTimeout(espera.current), []);
  const enviar = () => {
    const t = texto.trim();
    if (!t) return;
    setTexto(""); setMsgs((m) => [...m, { minha: true, texto: t }]);
    clearTimeout(espera.current);
    espera.current = setTimeout(() => setMsgs((m) => [...m, { minha: false, texto: RESPOSTAS[vez.current++ % RESPOSTAS.length] }]), 900);
  };
  return (
    <div className="flex h-full flex-col text-[14px]" style={{ color: C.tinta }}>
      <p className="px-3 pt-2 text-center text-[12px]" style={{ color: C.apagado }}>Conversa de exemplo: nada é enviado</p>
      <div aria-live="polite" className="z-rolagem min-h-0 flex-1 space-y-2 overflow-y-auto px-3 py-3">
        {msgs.map((m, i) => <p key={i} className={`w-fit max-w-[84%] rounded-[14px] px-3 py-2 ${m.minha ? "ml-auto" : ""}`} style={{ background: m.minha ? C.realce : C.folha }}>{m.texto}</p>)}
        <div ref={fim} />
      </div>
      <form onSubmit={(e) => { e.preventDefault(); enviar(); }} className="flex gap-2 border-t p-2.5" style={{ borderColor: C.linha }}>
        <input value={texto} onChange={(e) => setTexto(e.target.value)} aria-label="Mensagem" placeholder="Mensagem" className="z-foco min-w-0 flex-1 rounded-full border bg-transparent px-3.5 py-2 outline-none" style={{ borderColor: C.fio }} />
        <button type="submit" className="z-foco rounded-full px-3.5 py-2 font-semibold" style={{ background: C.ambar, color: C.sobre }}>Enviar</button>
      </form>
    </div>
  );
}
const conversaDaPrevia = (u: string) => <ConversaDeExemplo key={u} userId={u} />;
function useChatDeMentira(): ChatDaSala {
  const [janelas, setJanelas] = useState<Janela[]>([{ userId: GENTE[1].userId, aberta: false }]);
  const [naoLidas, setNaoLidas] = useState<Record<string, number>>({ [GENTE[1].userId]: 2 });
  return {
    gente: GENTE, eu: "a".repeat(24), online: new Set([GENTE[0].userId, GENTE[1].userId]), ligado: true, naoLidas, janelas, itens: {}, erro: null, conversaDaPrevia,
    abrir: async (u) => setJanelas((js) => abrirJanela(js, u)),
    alternar: (u) => { setJanelas((js) => alternarJanela(js, u)); setNaoLidas((n) => ({ ...n, [u]: 0 })); },
    minimizar: (u) => setJanelas((js) => minimizarJanela(js, u)),
    fechar: (u) => setJanelas((js) => fecharJanela(js, u)),
    lida: (u) => setNaoLidas((n) => ({ ...n, [u]: 0 })),
    naTela: naoFaz,
  };
}

// a vista "Estudar" pede uma pergunta no meio da lição (o formato é o do gerador)
const ESTUDO = {
  ...ESTUDO_EXEMPLO,
  arquivos: [...ESTUDO_EXEMPLO.arquivos, {
    id: "a1q", noId: "l11", nome: "quiz.md", tipo: "texto" as const, origem: "chat" as const, criadoEm: ESTUDO_EXEMPLO.arquivos[0].criadoEm + 1,
    conteudo: "# Quiz\n\n1. O que une os ossos do neurocrânio?\n   a) Tendões\n   b) Suturas\n   c) Discos\n\n<details><summary>Gabarito</summary>\n\n1. b — Suturas são articulações fibrosas que quase não se movem no adulto.\n\n</details>\n",
  }],
};

// ?fases: um estudo como o do gerador (4 fases, nomes longos, lição comprida)
const lic = (id: string, titulo: string) => ({ id, tipo: "licao" as const, titulo, filhos: [] });
const PARAGRAFO = "Uma rede neural aprende ajustando pesos. Cada camada recebe números, multiplica pelos pesos, soma um viés e passa o resultado por uma função de ativação. Sem a ativação, empilhar camadas não adianta: a rede inteira vira uma única conta linear. Com ela, cada camada dobra um pouco o espaço dos dados, e as dobras somadas separam o que antes estava misturado.";
const FASES = {
  ...ESTUDO_EXEMPLO, id: "e-fases", titulo: "Deep Learning na prática",
  arvore: [
    { id: "f1", tipo: "modulo" as const, titulo: "Fundamentos", filhos: [lic("l11", "Introdução ao Deep Learning"), lic("g2", "Funções de ativação"), lic("g3", "Descida do gradiente"), lic("g4", "Retropropagação")] },
    { id: "f2", tipo: "modulo" as const, titulo: "Construção da rede", filhos: [lic("g5", "Camadas convolucionais"), lic("g6", "Regularização"), lic("g7", "Hiperparâmetros"), lic("g8", "Batch normalization")] },
    { id: "f3", tipo: "modulo" as const, titulo: "Treino e avaliação", filhos: [lic("g9", "Conjunto de dados"), lic("g10", "Métricas de avaliação"), lic("g11", "Overfitting"), lic("g12", "Transfer learning")] },
    { id: "f4", tipo: "modulo" as const, titulo: "Projeto final", filhos: [lic("g13", "Montar o classificador"), lic("g14", "Publicar o modelo"), lic("g15", "Apresentação")] },
  ],
  arquivos: [
    { ...ESTUDO_EXEMPLO.arquivos[0], id: "f-t", conteudo: ["Por que isso importa", "A ideia central", "Como funciona, passo a passo", "Resumo"].map((t) => `## ${t}\n\n${PARAGRAFO}\n\n${PARAGRAFO}\n\n$$y = f(Wx + b)$$`).join("\n\n") },
  ],
};

const OUTROS = [
  { id: "e2", titulo: "Solana Blockchain Basics", quando: "Hoje" },
  { id: "e3", titulo: "Cálculo I: limites", quando: "Esta semana" },
  { id: "e4", titulo: "Bioquímica das proteínas", quando: "Esta semana" },
];

export default function Previa() {
  const [qual, setQual] = useState<"anatomia" | "fases" | "exatas" | "rim" | "led" | "coracao">("anatomia");
  const [presa, setPresa] = useState(false);
  const [slot, setSlot] = useState<HTMLDivElement | null>(null);
  const chat = useChatDeMentira();
  const [vista, setVista] = useState<"estudar" | "arquivos">("estudar");
  const vistasLado = [
    { id: "estudar", rotulo: "Estudar", Icone: GraduationCap, ativa: vista === "estudar", onClick: () => setVista("estudar") },
    { id: "arquivos", rotulo: "Resumo", Icone: ClipboardList, ativa: vista === "arquivos", onClick: () => setVista("arquivos") },
  ];
  useEffect(() => { const q = new URLSearchParams(location.search); setQual(q.has("fases") ? "fases" : q.has("exatas") ? "exatas" : q.has("rim") ? "rim" : q.has("led") ? "led" : q.has("coracao") ? "coracao" : "anatomia"); }, []);
  const recuo = (presa ? SIDEBAR_ABERTA : SIDEBAR_FECHADA) + 26 + 16;

  return (
    <div className="dark" style={{ position: "fixed", inset: 0, zIndex: 2000, background: "#05060c" }}>
      <SkinDoLab />
      <SidebarLabSimulada presa={presa} onPresa={setPresa} onSlot={setSlot} />
      <div className="absolute inset-y-4 right-4 overflow-hidden rounded-[20px] border border-white/10" style={{ left: recuo, transition: "left .22s" }}>
        <SalaEstudo key={qual} estudo={qual === "fases" ? FASES : qual === "exatas" ? ESTUDO_EXATAS : qual === "rim" ? ESTUDO_RIM : qual === "led" ? ESTUDO_LED : qual === "coracao" ? ESTUDO_CORACAO : ESTUDO} modoEstudo={vista === "estudar"} resumo={{ onEstudar: () => setVista("estudar") }} vistasLado={vistasLado} onSairDoCentro={() => setVista("arquivos")} outros={OUTROS} slotSidebar={slot} chatPrevia={chat} />
      </div>
    </div>
  );
}
