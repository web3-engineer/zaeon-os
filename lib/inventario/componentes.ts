/**
 * lib/inventario/componentes.ts — O INVENTÁRIO DO QUE O AGENTE PODE CHAMAR, com o estado de cada peça.
 *
 * Existe porque "está no código" não é "dá para chamar". Uma ferramenta só chega ao turno se passar por TRÊS portas:
 *   1. estar REGISTRADA no processo (algumas só entram com o servidor configurado);
 *   2. estar na LISTA DE PERMISSÃO de alguma agente (`TOOLS_BASE` ou a habilidade dela): fora dela, o portão nega;
 *   3. não ter sido tirada pelos ajustes da pessoa (sem internet, só consulta).
 * Em 31/12/2026 este levantamento achou `activate_skill` e `descrever_video` presas na porta 2: registradas,
 * anunciadas, e negadas em toda chamada. As funções aqui são PURAS (recebem o que existe e devolvem as fichas), para
 * a tela (app/zz-componentes) e os testes lerem a mesma verdade.
 */
import { estaDesligada } from "@/lib/agent/desligadas";

export type EstadoDaPeca = "chamavel" | "depende_do_servidor" | "desligada" | "sem_permissao" | "recusada";
export const NOME_DO_ESTADO: Record<EstadoDaPeca, string> = { chamavel: "No ar", depende_do_servidor: "Depende do servidor", desligada: "Desligada", sem_permissao: "Sem permissão", recusada: "Recusada" };

export type FerramentaRegistrada = { nome: string; risco: string; origem: string; descricao?: string; /** letras que a linha desta ferramenta ocupa no cardápio do prompt de ação (0 = não entra no cardápio) */ pesoNoCardapio?: number };
export type FichaDaFerramenta = {
  tipo: "ferramenta"; nome: string; faz: string; estado: EstadoDaPeca; porque: string; comoChama: string;
  risco: string; origem: "casa" | "conector"; registrada: boolean; agentes: string[];
  /** o ajuste “Não buscar na internet” tira esta do turno */ saiSemInternet: boolean;
  /** o ajuste “Só consultar” tira esta do turno (tudo que não é leitura) */ saiSoConsulta: boolean;
  /** letras que ela soma ao prompt em que a agente escolhe o que chamar (vai até duas vezes por turno) */ pesoNoCardapio: number;
};
export type EntradaDasFerramentas = {
  registradas: readonly FerramentaRegistrada[]; base: readonly string[]; porHabilidade: Readonly<Record<string, readonly string[]>>;
  agentes: Readonly<Record<string, { habilidades: readonly string[] }>>; deInternet: readonly string[]; frases?: ReadonlyMap<string, string>;
  /** FERRAMENTAS_DESLIGADAS do servidor (lib/agent/desligadas) */ desligadas?: readonly string[];
};

export function fichasDasFerramentas(e: EntradaDasFerramentas): FichaDaFerramenta[] {
  const registro = new Map(e.registradas.map((r) => [r.nome, r] as const));
  const todasAsAgentes = Object.keys(e.agentes).sort();
  const quemTem = (nome: string): string[] => e.base.includes(nome) ? todasAsAgentes : todasAsAgentes.filter((a) => e.agentes[a].habilidades.some((h) => (e.porHabilidade[h] ?? []).includes(nome)));
  const nomes = [...new Set([...registro.keys(), ...e.base, ...Object.values(e.porHabilidade).flat()])].sort();
  return nomes.map((nome): FichaDaFerramenta => {
    const r = registro.get(nome), agentes = quemTem(nome), origem = nome.startsWith("mcp:") ? "conector" as const : "casa" as const;
    const fora = estaDesligada(nome, e.desligadas ?? []);
    const estado: EstadoDaPeca = fora ? "desligada" : !r ? "depende_do_servidor" : agentes.length ? "chamavel" : "sem_permissao";
    const porque = estado === "chamavel" ? (agentes.length === todasAsAgentes.length ? "Registrada e na lista de todas as agentes." : `Registrada; só quem tem a habilidade usa: ${agentes.join(", ")}.`)
      : estado === "desligada" ? "Desligada pelo operador em FERRAMENTAS_DESLIGADAS: o portão nega até o nome sair da lista (vale no turno seguinte)."
      : estado === "depende_do_servidor" ? (origem === "conector" ? "Está na lista de permissão, mas só entra quando o conector está ligado e responde." : "Está na lista de permissão, mas não foi registrada neste servidor: falta a configuração que ela exige.")
      : "Registrada, mas fora da lista de permissão de todas as agentes: o portão nega toda chamada.";
    const risco = r?.risco ?? "desconhecido";
    return {
      tipo: "ferramenta", nome, faz: (e.frases?.get(nome) ?? r?.descricao ?? "").trim() || "Sem descrição.", estado, porque,
      comoChama: estado === "chamavel" ? "A agente decide chamar quando o pedido da pessoa combina com a descrição. Não há botão: é pelo que a pessoa escreve no chat." : estado === "desligada" ? "Fora do ar por decisão do operador." : estado === "depende_do_servidor" ? "Ainda não dá para chamar neste servidor." : "Não dá para chamar: precisa entrar na lista de permissão.",
      risco, origem, registrada: !!r, agentes, saiSemInternet: e.deInternet.includes(nome), saiSoConsulta: !!r && risco !== "read", pesoNoCardapio: r?.pesoNoCardapio ?? 0,
    };
  });
}

export type SkillLida = { nome: string; descricao: string; letras: number; familia?: string; agente?: string; tags?: readonly string[]; naLoja?: boolean };
export type FichaDaSkill = {
  tipo: "skill"; nome: string; faz: string; estado: EstadoDaPeca; porque: string; comoChama: string;
  familia: string; agente: string | null; tags: string[]; letras: number; naLoja: boolean;
};
export function fichasDasSkills(e: { skills: readonly SkillLida[]; recusadas: readonly { nome: string; motivo: string }[]; ativadorChamavel: boolean; /** SKILLS_DESLIGADAS */ desligadas?: readonly SkillLida[]; /** activate_skill está em FERRAMENTAS_DESLIGADAS */ ativadorDesligado?: boolean }): FichaDaSkill[] {
  const foraDoAr = (s: SkillLida, porque: string): FichaDaSkill => ({ tipo: "skill", nome: s.nome, faz: s.descricao, estado: "desligada", porque, comoChama: "Fora do ar por decisão do operador.", familia: s.familia ?? "procedimento", agente: s.agente ?? null, tags: [...(s.tags ?? [])], letras: s.letras, naLoja: !!s.naLoja });
  const desligadas = (e.desligadas ?? []).map((s) => foraDoAr(s, "Desligada pelo operador em SKILLS_DESLIGADAS: não entra no cardápio até o nome sair da lista e o servidor reiniciar."));
  if (e.ativadorDesligado) return [...e.skills.map((s) => foraDoAr(s, "A ferramenta que abre as skills (activate_skill) está em FERRAMENTAS_DESLIGADAS: nenhuma skill abre enquanto ela estiver lá.")), ...desligadas].sort((a, b) => a.nome.localeCompare(b.nome));
  const boas = e.skills.map((s): FichaDaSkill => ({
    tipo: "skill", nome: s.nome, faz: s.descricao, estado: e.ativadorChamavel ? "chamavel" : "sem_permissao",
    porque: e.ativadorChamavel ? "Está no cardápio de skills de todo turno do chat e o corpo chega pela ferramenta activate_skill." : "Está no cardápio, mas a ferramenta que carrega o corpo (activate_skill) não pode ser chamada: a agente vê o nome e não consegue abrir.",
    comoChama: e.ativadorChamavel ? "A agente lê a linha da skill no cardápio e a ativa quando o pedido combina. A pessoa também pode pedir pelo nome." : "Não dá para chamar enquanto activate_skill estiver fora do ar.",
    familia: s.familia ?? "procedimento", agente: s.agente ?? null, tags: [...(s.tags ?? [])], letras: s.letras, naLoja: !!s.naLoja,
  }));
  const ruins = e.recusadas.map((r): FichaDaSkill => ({ tipo: "skill", nome: r.nome, faz: "", estado: "recusada", porque: `Recusada na leitura: ${r.motivo}`, comoChama: "Não entra no cardápio até o motivo ser corrigido.", familia: "procedimento", agente: null, tags: [], letras: 0, naLoja: false }));
  return [...boas, ...ruins, ...desligadas].sort((a, b) => a.nome.localeCompare(b.nome));
}

export type Ficha = FichaDaFerramenta | FichaDaSkill;
export type ResumoDoInventario = { total: number; porEstado: Record<EstadoDaPeca, number>; ferramentas: number; skills: number; precisamDeAtencao: string[];
  /** o cardápio das ferramentas NO AR: total de letras e as mais pesadas (cada agente vê só as suas, então é o teto) */ cardapio: { letras: number; maisPesadas: { nome: string; letras: number }[] } };
export function resumoDoInventario(fichas: readonly Ficha[]): ResumoDoInventario {
  const porEstado: Record<EstadoDaPeca, number> = { chamavel: 0, depende_do_servidor: 0, desligada: 0, sem_permissao: 0, recusada: 0 };
  for (const f of fichas) porEstado[f.estado]++;
  const noAr = fichas.filter((f): f is FichaDaFerramenta => f.tipo === "ferramenta" && f.estado === "chamavel" && f.pesoNoCardapio > 0);
  const cardapio = { letras: noAr.reduce((n, f) => n + f.pesoNoCardapio, 0), maisPesadas: [...noAr].sort((x, y) => y.pesoNoCardapio - x.pesoNoCardapio || x.nome.localeCompare(y.nome)).slice(0, 5).map((f) => ({ nome: f.nome, letras: f.pesoNoCardapio })) };
  return { cardapio, total: fichas.length, porEstado, ferramentas: fichas.filter((f) => f.tipo === "ferramenta").length, skills: fichas.filter((f) => f.tipo === "skill").length, precisamDeAtencao: fichas.filter((f) => f.estado === "sem_permissao" || f.estado === "recusada").map((f) => f.nome) };
}
