/**
 * lib/conselho/especialistas.ts — o catálogo de especialistas e a montagem do conselho (PURO; K3).
 *
 * Os 13 papéis do agent-council (andrewvaughan, MIT) — traduzidos e adaptados, não copiados —, mais
 * os papéis acadêmicos e o mentor de domínio. Cada papel é "vestido" por um agente do roster (rosto,
 * nome e voz): quem tem avatar vivo vem primeiro, porque o board mostra o rosto.
 */
import type { Dominio } from "@/lib/estudo/gerador/tipos";
import type { Ficha } from "./ficha";
import type { Referencia } from "./referencias";

export type PapelEspecialista =
  | "estrategista_produto" | "entrega_enxuta" | "design" | "operacoes_custos" | "engenheiro_principal" | "front" | "back"
  | "plataforma" | "seguranca" | "qa" | "devx" | "conteudo" | "performance"
  | "metodologo" | "estatistico" | "revisor_literatura" | "editor_abnt" | "etica_pesquisa"
  | "mentor_dominio";

export type Especialista = {
  papel: PapelEspecialista; rotulo: string; foco: string[]; perguntasChave: string[]; criteriosDeVoto: string[];
  tier: "barato" | "forte";
  /** Do roster: quem "veste" o papel (avatar, nome, voz). */
  agentKey: string;
  /** RESERVADO: o dono configura depois (C9). Vazio = padrão. */
  comportamento?: string;
};

const e = (
  papel: PapelEspecialista, agentKey: string, rotulo: string, foco: string[], perguntasChave: string[], criteriosDeVoto: string[],
  tier: Especialista["tier"] = "barato",
): Especialista => ({ papel, rotulo, foco, perguntasChave, criteriosDeVoto, tier, agentKey });

export const ESPECIALISTAS: Readonly<Record<PapelEspecialista, Especialista>> = {
  estrategista_produto: e("estrategista_produto", "nina", "Estrategista de Produto",
    ["problema real e para quem", "o que entra e o que fica de fora", "como saber que deu certo"],
    ["Quem tem esse problema hoje e como resolve sem isto?", "Qual é a menor versão que já ajuda alguém?"],
    ["bloqueio se ninguém sabe dizer quem usa", "ressalva se o escopo não cabe no prazo do grupo"]),
  entrega_enxuta: e("entrega_enxuta", "agronomia", "Entrega Enxuta",
    ["fatiar em passos pequenos", "cortar desperdício", "ritmo do grupo"],
    ["O que dá para entregar nesta semana?", "Que passo está grande demais para uma pessoa?"],
    ["bloqueio se o próximo passo não cabe em poucos dias", "ressalva se há trabalho sem dono"]),
  design: e("design", "eiffel", "Design",
    ["a experiência de quem usa", "clareza antes de enfeite", "acessibilidade"],
    ["O que a pessoa vê e faz no primeiro minuto?", "Onde ela pode se perder?"],
    ["bloqueio se o fluxo principal não foi desenhado", "ressalva se ignora quem tem menos recurso (celular fraco, pouca leitura)"]),
  operacoes_custos: e("operacoes_custos", "eng-energias", "Operações e Custos",
    ["quanto custa manter", "quem cuida depois de pronto", "dependências pagas"],
    ["Quanto isto custa por mês rodando?", "O que para de funcionar se ninguém cuidar?"],
    ["bloqueio se o custo recorrente não tem quem pague", "ressalva se depende de serviço que pode sumir"]),
  engenheiro_principal: e("engenheiro_principal", "teo", "Engenheiro Principal",
    ["a arquitetura mais simples que funciona", "riscos técnicos", "o que é difícil de desfazer"],
    ["Qual decisão aqui é cara de reverter?", "O que dá para adiar sem dor?"],
    ["bloqueio em decisão irreversível sem alternativa discutida", "ressalva em complexidade sem necessidade"], "forte"),
  front: e("front", "eng-computacao", "Front-end",
    ["telas e estados", "o que roda no aparelho da pessoa", "responsivo"],
    ["Quais são as 3 telas que importam?", "O que acontece quando a rede cai?"],
    ["ressalva se não há estado de erro e de vazio", "bloqueio se a tela principal depende de algo que não existe"]),
  back: e("back", "software", "Back-end",
    ["dados e regras", "contratos entre as partes", "o que precisa ser guardado"],
    ["Quais dados precisam existir e quem pode ver cada um?", "Qual é o contrato mínimo entre tela e servidor?"],
    ["bloqueio se o modelo de dados não fecha com o que a tela promete", "ressalva sem plano de erro"]),
  plataforma: e("plataforma", "infra", "Plataforma",
    ["onde isto roda", "como publicar e voltar atrás", "observabilidade mínima"],
    ["Como isto vai para o ar e como volta?", "Como saber que quebrou?"],
    ["bloqueio se não há como publicar de graça ou barato", "ressalva sem caminho de volta"]),
  seguranca: e("seguranca", "seguranca", "Segurança",
    ["dado pessoal", "quem pode fazer o quê", "o pior que alguém mal-intencionado faz"],
    ["Que dado pessoal entra aqui e onde fica?", "O que um usuário consegue ver de outro?"],
    ["bloqueio se expõe dado pessoal sem consentimento", "bloqueio com segredo no código", "ressalva sem controle de acesso descrito"], "forte"),
  qa: e("qa", "examiner", "Qualidade (QA)",
    ["como provar que funciona", "casos de borda", "critério de pronto"],
    ["Como alguém de fora confere que isto funciona?", "Qual caso estranho quebra primeiro?"],
    ["bloqueio se 'pronto' não tem critério conferível", "ressalva sem teste do caminho principal"]),
  devx: e("devx", "psicologia", "Experiência de quem constrói",
    ["o grupo consegue trabalhar junto", "ambiente simples de montar", "documentar o mínimo"],
    ["Uma pessoa nova consegue rodar isto em 15 minutos?", "Onde o grupo vai travar um no outro?"],
    ["ressalva se só uma pessoa sabe rodar", "ressalva sem divisão clara de quem faz o quê"]),
  conteudo: e("conteudo", "caio", "Conteúdo",
    ["o texto que a pessoa lê", "explicar sem jargão", "o que publicar"],
    ["Como explicar isto em 2 frases para quem não é da área?", "Que texto precisa existir no dia do lançamento?"],
    ["ressalva se a explicação só serve para especialista", "bloqueio em afirmação pública sem fonte"]),
  performance: e("performance", "fisica", "Performance",
    ["rápido no aparelho fraco", "o que pesa", "medir antes de otimizar"],
    ["O que aqui pode ficar lento com 100 pessoas usando?", "Como medir isso sem ferramenta cara?"],
    ["ressalva sem medida nenhuma", "bloqueio se o caminho principal não roda em celular simples"]),
  metodologo: e("metodologo", "biologia", "Metodólogo",
    ["pergunta de pesquisa", "desenho do estudo", "o que conta como evidência"],
    ["A pergunta é respondível com o que o grupo consegue coletar?", "Que viés derruba este desenho?"],
    ["bloqueio se o método não responde à pergunta", "ressalva em amostra de conveniência não declarada"], "forte"),
  estatistico: e("estatistico", "noether", "Estatístico",
    ["tamanho de amostra", "que análise cabe", "não ler demais no dado"],
    ["Quantos casos são necessários para dizer algo?", "Que comparação é justa aqui?"],
    ["bloqueio em conclusão causal sem desenho para isso", "ressalva sem plano de análise antes da coleta"]),
  revisor_literatura: e("revisor_literatura", "aura", "Revisor de Literatura",
    ["o que já se sabe", "a lacuna real", "fonte conferida"],
    ["O que as fontes conferidas dizem e onde discordam?", "Isto já foi feito? O que muda aqui?"],
    ["bloqueio em 'ninguém fez' sem busca", "ressalva em fonte única"]),
  editor_abnt: e("editor_abnt", "scholar", "Editor ABNT",
    ["estrutura do texto acadêmico", "citação e referência", "clareza"],
    ["Cada afirmação tem de onde veio?", "A estrutura segue o que a banca espera?"],
    ["bloqueio em citação sem referência", "ressalva em estrutura fora da norma"]),
  etica_pesquisa: e("etica_pesquisa", "zenita", "Ética em Pesquisa",
    ["gente como participante", "consentimento", "risco e benefício", "aval humano antes de publicar"],
    ["Alguém pode sair prejudicado por isto existir?", "Quem precisa autorizar antes?"],
    ["bloqueio em coleta com pessoas sem consentimento", "bloqueio em orientação de saúde sem aval de profissional", "ressalva sem plano de anonimização"], "forte"),
  mentor_dominio: e("mentor_dominio", "psicologia", "Mentor do domínio",
    ["o que a área exige", "erro clássico de iniciante", "o padrão da profissão"],
    ["O que um profissional da área olharia primeiro?", "Que erro de iniciante este plano comete?"],
    ["bloqueio se contraria prática básica da área", "ressalva se ignora o padrão da profissão"]),
};

/** O mentor do curso mais próximo, por família do estudo (o primeiro livre veste o papel). */
export const MENTORES_POR_FAMILIA: Readonly<Record<Dominio, readonly string[]>> = {
  codigo: ["software", "eng-computacao", "infra", "dados-ia"],
  hardware: ["eng-computacao", "eng-energias", "fisica", "eng-civil"],
  saude: ["medicina", "enfermagem", "farmacia", "psicologia", "veterinaria"],
  pesquisa: ["biologia", "quimica", "fisica", "matematica", "psicologia"],
  projeto: ["eng-civil", "agronomia", "psicologia", "eng-energias"],
  geral: ["psicologia", "biologia", "matematica", "agronomia"],
};

/** Persona da casa e mentor com o MESMO nome na tela: os dois não sentam no mesmo conselho. */
const MESMO_ROSTO: readonly (readonly [string, string])[] = [
  ["teo", "software"], ["zaeon", "dados-ia"], ["eiffel", "eng-civil"], ["noether", "matematica"],
];
const rostoDe = (k: string): string => MESMO_ROSTO.find((p) => p.includes(k))?.[0] ?? k;

export const CONSELHO_MIN = 3, CONSELHO_MAX = 7;
const RESERVAS: readonly PapelEspecialista[] = ["mentor_dominio", "revisor_literatura", "qa", "entrega_enxuta"];

/**
 * A referência diz os lugares; a Ficha preenche. Obrigatórios primeiro, depois os condicionais cuja
 * `quando(ficha)` é verdadeira; 3..7 membros; um `agentKey` (e um rosto) não veste dois papéis.
 */
export function montarConselho(refs: Referencia[], ficha: Ficha, o: { max?: number } = {}): { pi: "zaeon"; membros: Especialista[] } {
  const max = Math.max(CONSELHO_MIN, Math.min(CONSELHO_MAX, Math.floor(o.max ?? CONSELHO_MAX)));
  const lugares = refs.flatMap((r) => r.lugares);
  const papeis: PapelEspecialista[] = [];
  const por = (p: PapelEspecialista) => { if (!papeis.includes(p)) papeis.push(p); };
  lugares.filter((l) => l.obrigatorio).forEach((l) => por(l.papel));
  lugares.filter((l) => !l.obrigatorio && l.quando?.(ficha)).forEach((l) => por(l.papel));
  for (const p of RESERVAS) { if (papeis.length >= CONSELHO_MIN) break; por(p); }

  const familia: Dominio = refs[0]?.familia ?? "geral";
  const usados = new Set<string>([rostoDe("zaeon")]); // o PI já está sentado
  const livre = (k: string) => !usados.has(rostoDe(k));
  const mentorLivre = () => [...MENTORES_POR_FAMILIA[familia], ...Object.values(MENTORES_POR_FAMILIA).flat()].find(livre);

  const membros: Especialista[] = [];
  for (const papel of papeis.slice(0, max)) {
    const base = ESPECIALISTAS[papel];
    const agentKey = papel !== "mentor_dominio" && livre(base.agentKey) ? base.agentKey : mentorLivre();
    if (!agentKey) continue;
    usados.add(rostoDe(agentKey));
    membros.push({ ...base, agentKey });
  }
  return { pi: "zaeon", membros };
}
