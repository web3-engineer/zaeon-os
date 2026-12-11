"use client";
/**
 * PreviaAoVivo — o painel do Conselho com eventos SIMULADOS (prévia /zz-conselho, sem login, banco, modelo ou Pusher):
 * um roteiro fixo dos eventos K5 anda num setInterval e passa pelo MESMO `reduzir` da sala. Pausa com a aba escondida.
 */
import { useEffect, useReducer, useState } from "react";
import PainelConselho from "./PainelConselho";
import EspacoDeConstrucao from "./EspacoDeConstrucao";
import { ehBinario, materialDoArquivo, materialDoLink, linkDoConteudo, recusaDoBinario, type ItemMaterial } from "./useMaterial";

/** "Seu espaço" da prévia: guarda só na memória da página (nada vai ao servidor) */
function EspacoDaPrevia() {
  const [itens, setItens] = useState<ItemMaterial[]>(() => [
    { id: "a1", noId: "l1", nome: "Roteiro das entrevistas.md", tipo: "texto", criadoEm: Date.now() - 86_400_000, meu: true, link: null },
    { id: "a2", noId: "l1", nome: "Artigo sobre caronas", tipo: "texto", criadoEm: Date.now() - 3_600_000, meu: true, link: { url: "https://exemplo.org/artigo", titulo: "Artigo sobre caronas", host: "exemplo.org" } },
  ]);
  const por = (nome: string, tipo: string, conteudo: string) => setItens((v) => [{ id: `p${v.length}${Date.now()}`, noId: "l1", nome, tipo, criadoEm: Date.now(), meu: true, link: linkDoConteudo(conteudo) }, ...v]);
  return (
    <EspacoDeConstrucao material={{
      carregado: true, edita: true, itens, lugares: [{ id: "l1", titulo: "Ideias › Entender o problema" }, { id: "l2", titulo: "Prova de conceito › Primeira versão" }],
      anexarArquivo: async (f) => {
        if (ehBinario(f.name)) { const e = recusaDoBinario(f.name, f.size); if (e) return e; setItens((v) => [{ id: `b${v.length}${Date.now()}`, noId: "l1", nome: f.name, tipo: "texto", criadoEm: Date.now(), meu: true, link: null, anexo: { url: URL.createObjectURL(f), imagem: !/\.pdf$/i.test(f.name) } }, ...v]); return null; }
        const m = materialDoArquivo(f.name, await f.text()); if (!m.ok) return m.erro; por(m.novo.nome, m.novo.tipo, m.novo.conteudo); return null; },
      anexarLink: async (u, t) => { const m = materialDoLink(u, t); if (!m.ok) return m.erro; por(m.novo.nome, m.novo.tipo, m.novo.conteudo); return null; },
      apagar: async (id) => { setItens((v) => v.filter((x) => x.id !== id)); return null; },
    }} />
  );
}
import { reduzir, VAZIO, type Acao, type Rosto } from "./useConselho";
import { C } from "../estilo";

const EU = "eu-previa";
const OPCOES = [
  { id: "o1", titulo: "Caronas só com e-mail da universidade", racional: "Resolve a confiança logo na entrada." },
  { id: "o2", titulo: "Mural de caronas aberto a todos", racional: "Mais gente no começo, mas sem garantia de quem é quem." },
  { id: "o3", titulo: "Grupo fechado por curso", racional: "Simples de testar, difícil de crescer." },
];
const no = (nivel: number, estado: string, extra: Record<string, unknown> = {}) => ({ id: `n${nivel}`, ciclo: 1, nivel, estado, titulo: "", perguntas: [], opcoes: [], registro: null, encerradaPor: null, ataArquivoId: null, atualizadoEm: 0, ...extra });
const decidido = (nivel: number, titulo: string, membros: Rosto[]) => no(nivel, "decidido", {
  titulo, opcoes: OPCOES, ataArquivoId: `ata${nivel}`,
  registro: { pauta: titulo, opcoes: OPCOES, escolhida: "o1", motivo: "É o menor passo que já prova a confiança.", consenso: "Começar pelo e-mail institucional.", hipoteses: [], encerradaPor: "fim",
    votos: membros.map((m, i) => ({ agentKey: m.agentKey, valor: i === 1 ? "ressalva" : "aprova", justificativa: "" })),
    passos: [{ userId: EU, passo: "Escrever o resumo do problema em 5 linhas", onde: "Lição 1", prazoDias: 3 }] },
});

/** o roteiro: cada passo é uma leva de eventos; no fim, recomeça */
function roteiro(pi: Rosto, membros: Rosto[]): Acao[][] {
  const fala = (m: Rosto, rodada: number, texto: string): Acao[] => [
    { t: "estado", p: { agentKey: m.agentKey, estado: "redigindo", noId: "n4", frase: `${m.nome} está escrevendo…` } },
    { t: "fala", p: { noId: "n4", nivel: 4, quem: m.agentKey, papel: m.papel ?? "", rodada, texto } },
  ];
  const cala = (m: Rosto): Acao => ({ t: "estado", p: { agentKey: m.agentKey, estado: "ocioso", frase: "" } });
  const falas = ["Sem o e-mail da universidade ninguém confia em entrar no carro de um estranho. Eu começaria por aí.", "Concordo, mas o cadastro tem que caber em uma tela. Se pedir documento, metade desiste.", "Dá para validar o domínio do e-mail sem guardar senha nenhuma. É um dia de trabalho.", "Antes de construir, vale testar com 10 colegas num formulário. Se ninguém oferecer carona, o problema é outro."];
  const passos: Acao[][] = [[{ t: "no", p: { noId: "n4", nivel: 4, ciclo: 1, estado: "debatendo" } }, { t: "estado", p: { agentKey: pi.agentKey, estado: "planejando", frase: "" } }]];
  membros.slice(0, 4).forEach((m, i) => { passos.push([...(i ? [cala(membros[i - 1])] : [cala(pi)]), ...fala(m, 1, falas[i % falas.length])]); });
  passos.push([cala(membros[Math.min(3, membros.length - 1)])]);
  // cada um justifica o voto (com a palavra) e o placar sobe
  membros.forEach((m, i) => passos.push([
    ...(i ? [cala(membros[i - 1])] : []),
    { t: "estado", p: { agentKey: m.agentKey, estado: "redigindo", noId: "n4", frase: "" } },
    { t: "voto", p: { noId: "n4", agentKey: m.agentKey, valor: i === 2 ? "ressalva" : "aprova" } },
  ]));
  passos.push([cala(membros[membros.length - 1])]);
  passos.push([{ t: "recado-meu", texto: "Vi que você parou na Lição 2. O que travou: o conteúdo ou o tempo?" }]);
  passos.push([], []);
  return passos;
}

export default function PreviaAoVivo({ pi, membros }: { pi: Rosto; membros: Rosto[] }) {
  const inicial = (): ReturnType<typeof reduzir> => reduzir(VAZIO, { t: "leitura", d: {
    eu: EU, papel: "editor",
    conselho: { estado: "ativo", ciclo: 1, nivelAtual: 3, pi, membros },
    nos: [decidido(1, "Interpretar o tema", membros), decidido(2, "Fundamentar", membros), decidido(3, "Idear: três caminhos", membros), no(4, "aberto", { titulo: "Decidir: qual caminho o grupo segue?", opcoes: OPCOES })],
    padrinho: { ...membros[0], silenciado: false, ultimoRecado: null },
  } });
  const [estado, dispatch] = useReducer(reduzir, undefined, inicial);
  const [volta, setVolta] = useState(0);
  useEffect(() => {
    const passos = roteiro(pi, membros); let i = 0;
    const t = setInterval(() => {
      if (document.visibilityState === "hidden") return;
      if (i >= passos.length) { clearInterval(t); setVolta((v) => v + 1); return; }
      for (const a of passos[i++]) dispatch(a);
    }, 1400);
    return () => clearInterval(t);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [volta]);
  useEffect(() => { if (volta) dispatch({ t: "leitura", d: { eu: EU, papel: "editor", conselho: { estado: "ativo", ciclo: 1, nivelAtual: 3, pi, membros }, nos: inicial().nos, padrinho: { ...membros[0], silenciado: false, ultimoRecado: null } } }); /* eslint-disable-next-line react-hooks/exhaustive-deps */ }, [volta]);
  return (
    <div data-previa-ao-vivo style={{ background: C.fundo, borderRadius: 18, border: `1px solid ${C.fio}`, height: 760, overflow: "hidden" }}>
      <PainelConselho estado={estado} onFalarComPadrinho={async () => "Na prévia não há conversa: na sala, este botão abre as Mensagens com o padrinho."} onVerArquivos={() => undefined} onApagarCaderno={async () => null} espaco={<EspacoDaPrevia />} />
    </div>
  );
}
