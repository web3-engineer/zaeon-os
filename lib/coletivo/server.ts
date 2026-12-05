/**
 * lib/coletivo/server.ts — a SALA de estudo coletivo no servidor (banco e modelo injetados; as rotas passam o Prisma).
 *   - criar/listar/ler a sala (o estado de cada pessoa vem do SkillProgress + os testes desta sala);
 *   - convite por link assinado (o esquema da cartolina) e entrar/remover;
 *   - teste INDIVIDUAL (a trava de avançar) e, quando passa, o gancho que abre o teste COLETIVO no canal da sala;
 *   - os blocos que a turma acrescenta ao quadro do tema.
 * Regras de acesso: participantes = [dono, ...membros]; quem não é participante não vê nada (null → 404 na rota).
 */
import type { SkillNodeState, SkillTreeDTO } from "@/lib/skilltree/types";
import { criarConvite, lerConvite, novoSal } from "@/lib/cartolina/convite";
import { temasNaSala, visiveis, podeComecarTeste, type TemaNaSala } from "./progresso";
import {
  N_INDIVIDUAL, POR_PESSOA_COLETIVO, avaliarRespostaTema, escolherParticipantes, gerarPerguntasTema, perguntasPorPessoa,
  resultadoIndividual, type Gen,
} from "./teste";
import type { Bloco } from "./quadro";

const DIA_MS = 24 * 3600_000;
export const TENTATIVAS_POR_DIA = 3;
const MAX_BLOCO = 4_000;
const oid = (s: unknown): s is string => typeof s === "string" && /^[a-f0-9]{24}$/i.test(s);

// ───────────────────────────── tipos ─────────────────────────────
export type SalaRow = {
  id: string; ownerId: string; titulo: string; topico: string; topicSlug: string; membros: string[]; canalId: string;
  conviteSalt?: string | null; createdAt: Date; updatedAt: Date;
};
export type Pergunta = { texto: string; paraId: string };
export type TesteRow = {
  id: string; salaId: string; nodeId: string; tipo: "individual" | "coletivo"; participantes: string[]; status: string;
  prontos: string[]; perguntas: unknown; respostas: string[]; notas: number[]; comentarios: string[];
  resultado?: unknown; createdAt: Date; encerradoEm?: Date | null;
};
export type TesteSalaDTO = {
  id: string; nodeId: string; tipo: "individual" | "coletivo"; status: string; participantes: string[]; prontos: string[];
  total: number; respondidas: number; notas: number[]; comentarios: string[];
  /** a pergunta da vez (null = acabou ou ainda aguardando) */
  daVez: { indice: number; texto: string; paraId: string } | null;
  resultado?: Record<string, { soma: number; aprovado: boolean }>;
};
export type PessoaDTO = { id: string; nome: string; avatar: string | null };
export type SalaDTO = {
  id: string; titulo: string; topico: string; topicSlug: string; canalId: string; souDono: boolean;
  /** quem está lendo (a roda da turma e a voz precisam saber quem sou eu) */
  euId: string;
  eu: { temas: TemaNaSala[]; aFrente: number };
  turma: (PessoaDTO & { dono: boolean; temas: { id: string; status: TemaNaSala["status"] }[] })[];
  tarefas: TesteSalaDTO[];
};

type Col<R> = {
  findUnique(a: { where: Record<string, unknown> }): Promise<R | null>;
  findFirst(a: { where: Record<string, unknown>; orderBy?: Record<string, "asc" | "desc"> }): Promise<R | null>;
  findMany(a: { where?: Record<string, unknown>; orderBy?: Record<string, "asc" | "desc">; take?: number }): Promise<R[]>;
  count(a: { where: Record<string, unknown> }): Promise<number>;
  create(a: { data: Record<string, unknown> }): Promise<R>;
  update(a: { where: Record<string, unknown>; data: Record<string, unknown> }): Promise<R>;
  updateMany(a: { where: Record<string, unknown>; data: Record<string, unknown> }): Promise<{ count: number }>;
};
export type DbColetivo = {
  salaColetiva: Col<SalaRow>;
  testeSala: Col<TesteRow>;
  blocoSala: Col<{ id: string; salaId: string; nodeId: string; autorId: string; tipo: string; conteudo: string; largura: number; createdAt: Date }>;
  quadroTema: Pick<Col<{ blocos: unknown }>, "findUnique">;
  canal: Pick<Col<{ id: string; membros: string[] }>, "create" | "updateMany">;
};

export type Deps = {
  /** a árvore do tema (gera ou reaproveita a cacheada) */
  arvore?: (topico: string) => Promise<SkillTreeDTO>;
  /** os temas com o domínio da pessoa (SkillProgress) */
  progresso: (userId: string, topicSlug: string) => Promise<{ topicLabel: string; states: SkillNodeState[] }>;
  pessoas?: (ids: string[]) => Promise<Map<string, { nome: string | null; avatar: string | null }>>;
  agora?: () => Date;
};
export type Efeitos = { falar: (canalId: string, texto: string) => Promise<void> };

export const participantesDa = (s: Pick<SalaRow, "ownerId" | "membros">): string[] => [s.ownerId, ...(s.membros ?? [])];
const agoraDe = (d: Deps) => (d.agora ? d.agora() : new Date());
const perguntasDe = (t: Pick<TesteRow, "perguntas">): Pergunta[] =>
  (Array.isArray(t.perguntas) ? t.perguntas : []).filter((p): p is Pergunta => !!p && typeof (p as Pergunta).texto === "string");
const aberto = (t: Pick<TesteRow, "status">) => t.status === "aguardando" || t.status === "em_andamento";
const vencido = (t: Pick<TesteRow, "createdAt">, agora: Date) => agora.getTime() - new Date(t.createdAt).getTime() > DIA_MS;

export function testeDTO(t: TesteRow): TesteSalaDTO {
  const ps = perguntasDe(t);
  const i = t.notas.length;
  const daVez = t.status === "em_andamento" && i < ps.length ? { indice: i, texto: ps[i].texto, paraId: ps[i].paraId } : null;
  const resultado = t.resultado && typeof t.resultado === "object" ? (t.resultado as TesteSalaDTO["resultado"]) : undefined;
  return {
    id: t.id, nodeId: t.nodeId, tipo: t.tipo, status: t.status, participantes: t.participantes, prontos: t.prontos ?? [],
    total: ps.length, respondidas: i, notas: t.notas, comentarios: t.comentarios, daVez, ...(resultado ? { resultado } : {}),
  };
}

// ───────────────────────────── estado por pessoa ─────────────────────────────
/** aprovados/validados/revisar de UMA pessoa a partir dos testes da sala */
export function marcasDe(testes: TesteRow[], userId: string): { aprovados: Set<string>; validados: Set<string>; revisar: Set<string> } {
  const aprovados = new Set<string>(), validados = new Set<string>(), malNoColetivo = new Set<string>();
  for (const t of testes) {
    if (!t.participantes.includes(userId)) continue;
    if (t.tipo === "individual" && t.status === "aprovado") aprovados.add(t.nodeId);
    if (t.tipo === "coletivo" && t.status === "encerrado") {
      const r = (t.resultado as Record<string, { aprovado?: boolean }> | null)?.[userId];
      if (r?.aprovado) validados.add(t.nodeId); else if (r) malNoColetivo.add(t.nodeId);
    }
  }
  const revisar = new Set([...malNoColetivo].filter((n) => !validados.has(n)));
  return { aprovados, validados, revisar };
}

async function temasDe(sala: SalaRow, userId: string, testes: TesteRow[], deps: Deps): Promise<TemaNaSala[]> {
  const { states } = await deps.progresso(userId, sala.topicSlug);
  const m = marcasDe(testes, userId);
  return temasNaSala(states, m.aprovados, m.validados, m.revisar);
}

/** testes abertos há mais de 24 h viram "expirado" (na leitura) */
async function expirarVencidos(db: DbColetivo, testes: TesteRow[], agora: Date): Promise<TesteRow[]> {
  const vencidos = testes.filter((t) => aberto(t) && vencido(t, agora));
  await Promise.all(vencidos.map((t) => db.testeSala.updateMany({ where: { id: t.id, status: t.status }, data: { status: "expirado", encerradoEm: agora } })));
  return testes.map((t) => (vencidos.includes(t) ? { ...t, status: "expirado" } : t));
}

// ───────────────────────────── sala ─────────────────────────────
export async function criarSala(
  db: DbColetivo, e: { ownerId: string; titulo: string; topico: string }, deps: Pick<Deps, "arvore">,
): Promise<{ ok: true; id: string } | { ok: false; reason: "invalid" | "arvore_indisponivel" }> {
  const titulo = String(e.titulo ?? "").replace(/\s+/g, " ").trim().slice(0, 120);
  const topico = String(e.topico ?? "").replace(/\s+/g, " ").trim().slice(0, 120);
  if (!oid(e.ownerId) || !titulo || topico.length < 2) return { ok: false, reason: "invalid" };
  const arvore = deps.arvore ?? (async (t: string) => (await import("@/lib/skilltree/generate")).getOrCreateSkillTree(t));
  const tree = await arvore(topico).catch(() => null);
  // a trilha de reserva não é cacheada: os ids mudariam na próxima geração e a sala apontaria pra temas que somem
  if (!tree || tree.degraded || !tree.nodes.length) return { ok: false, reason: "arvore_indisponivel" };
  const canal = await db.canal.create({ data: { ownerId: e.ownerId, titulo: `Turma · ${titulo}`, acesso: "turma", membros: [], agentes: ["aura", "examiner"] } });
  const sala = await db.salaColetiva.create({ data: { ownerId: e.ownerId, titulo, topico: tree.topicLabel || topico, topicSlug: tree.topicSlug, membros: [], canalId: canal.id } });
  await db.canal.updateMany({ where: { id: canal.id }, data: { salaColetivaId: sala.id } });
  return { ok: true, id: sala.id };
}

export async function listarSalas(db: DbColetivo, userId: string) {
  const salas = await db.salaColetiva.findMany({ where: { OR: [{ ownerId: userId }, { membros: { has: userId } }] }, orderBy: { updatedAt: "desc" }, take: 50 });
  return salas.map((s) => ({ id: s.id, titulo: s.titulo, topico: s.topico, souDono: s.ownerId === userId, pessoas: participantesDa(s).length, updatedAt: s.updatedAt }));
}

/** a sala, se a pessoa participa; senão null (a rota responde 404) */
export async function salaDoUsuario(db: DbColetivo, salaId: string, userId: string): Promise<SalaRow | null> {
  if (!oid(salaId)) return null;
  const s = await db.salaColetiva.findUnique({ where: { id: salaId } });
  return s && participantesDa(s).includes(userId) ? s : null;
}

export async function lerSala(db: DbColetivo, salaId: string, userId: string, deps: Deps): Promise<SalaDTO | null> {
  const sala = await salaDoUsuario(db, salaId, userId);
  if (!sala) return null;
  const agora = agoraDe(deps);
  const testes = await expirarVencidos(db, await db.testeSala.findMany({ where: { salaId } }), agora);
  const ids = participantesDa(sala);
  const [gente, temasPorPessoa] = await Promise.all([
    deps.pessoas ? deps.pessoas(ids).catch(() => new Map()) : Promise.resolve(new Map()),
    Promise.all(ids.map((id) => temasDe(sala, id, testes, deps).catch(() => [] as TemaNaSala[]))),
  ]);
  const meus = temasPorPessoa[ids.indexOf(userId)];
  const tarefas = testes
    .filter((t) => aberto(t) && t.participantes.includes(userId))
    .sort((a, b) => +new Date(b.createdAt) - +new Date(a.createdAt))
    .map(testeDTO);
  return {
    id: sala.id, titulo: sala.titulo, topico: sala.topico, topicSlug: sala.topicSlug, canalId: sala.canalId,
    souDono: sala.ownerId === userId,
    euId: userId,
    eu: visiveis(meus),
    turma: ids.map((id, i) => ({
      id, nome: gente.get(id)?.nome || "Alguém", avatar: gente.get(id)?.avatar ?? null, dono: id === sala.ownerId,
      temas: temasPorPessoa[i].map((t) => ({ id: t.id, status: t.status })),
    })),
    tarefas,
  };
}

// ───────────────────────────── convite ─────────────────────────────
export async function gerarLinkConvite(db: DbColetivo, salaId: string, userId: string): Promise<string | null> {
  const sala = await salaDoUsuario(db, salaId, userId);
  if (!sala || sala.ownerId !== userId) return null;
  let sal = sala.conviteSalt;
  if (!sal) {
    sal = novoSal();
    await db.salaColetiva.updateMany({ where: { id: sala.id }, data: { conviteSalt: sal } });
  }
  return `/coletivo/${sala.id}?convite=${encodeURIComponent(criarConvite(sala.id, "editor", sal))}`;
}

/** entra na sala (e no canal da turma) com o link; quem já participa só confirma. false = convite inválido */
export async function entrarComConvite(db: DbColetivo, salaId: string, userId: string, token: unknown, agora = Date.now()): Promise<boolean> {
  if (!oid(salaId) || !oid(userId)) return false;
  const lido = lerConvite(token, salaId, agora);
  if (!lido) return false;
  const sala = await db.salaColetiva.findUnique({ where: { id: salaId } });
  if (!sala || !sala.conviteSalt || sala.conviteSalt !== lido.sal) return false;
  if (participantesDa(sala).includes(userId)) return true;
  await db.salaColetiva.updateMany({ where: { id: salaId, NOT: { membros: { has: userId } } }, data: { membros: { push: userId } } });
  await db.canal.updateMany({ where: { id: sala.canalId, NOT: { membros: { has: userId } } }, data: { membros: { push: userId } } });
  return true;
}

export async function removerMembro(db: DbColetivo, salaId: string, donoId: string, userId: string): Promise<boolean> {
  const sala = await salaDoUsuario(db, salaId, donoId);
  if (!sala || sala.ownerId !== donoId || userId === donoId || !sala.membros.includes(userId)) return false;
  const membros = sala.membros.filter((m) => m !== userId);
  await db.salaColetiva.updateMany({ where: { id: salaId }, data: { membros } });
  await db.canal.updateMany({ where: { id: sala.canalId }, data: { membros } });
  return true;
}

// ───────────────────────────── teste individual ─────────────────────────────
type Falha = "not_found" | "travado" | "limite" | "modelo" | "invalid" | "repetir";

/** o material do tema (o quadro gerado, se já existe) — contexto das perguntas */
async function contextoDoTema(db: DbColetivo, topicSlug: string, nodeId: string): Promise<string> {
  const q = await db.quadroTema.findUnique({ where: { topicSlug_nodeId: { topicSlug, nodeId } } }).catch(() => null);
  const blocos = Array.isArray(q?.blocos) ? (q!.blocos as Bloco[]) : [];
  return blocos.map((b) => [b.titulo, b.texto, b.itens?.join("; "), b.pergunta].filter(Boolean).join(": ")).join("\n");
}

export async function comecarTesteIndividual(
  db: DbColetivo, e: { salaId: string; userId: string; nodeId: string }, deps: Deps, gen: Gen,
): Promise<{ ok: true; teste: TesteSalaDTO } | { ok: false; reason: Falha }> {
  const sala = await salaDoUsuario(db, e.salaId, e.userId);
  if (!sala || typeof e.nodeId !== "string") return { ok: false, reason: "not_found" };
  const agora = agoraDe(deps);
  const testes = await expirarVencidos(db, await db.testeSala.findMany({ where: { salaId: sala.id } }), agora);
  const temas = await temasDe(sala, e.userId, testes, deps);
  const tema = temas.find((t) => t.id === e.nodeId);
  if (!tema) return { ok: false, reason: "not_found" };
  const emCurso = testes.find((t) => t.tipo === "individual" && t.status === "em_andamento" && t.nodeId === e.nodeId && t.participantes.includes(e.userId));
  if (emCurso) return { ok: true, teste: testeDTO(emCurso) };   // retoma o que já começou
  if (!podeComecarTeste(tema)) return { ok: false, reason: "travado" };
  const tentativas = await db.testeSala.count({
    where: { salaId: sala.id, nodeId: e.nodeId, tipo: "individual", participantes: { has: e.userId }, createdAt: { gte: new Date(agora.getTime() - DIA_MS) } },
  });
  if (tentativas >= TENTATIVAS_POR_DIA) return { ok: false, reason: "limite" };
  const perguntas = await gerarPerguntasTema(
    { topico: sala.topico, tema: tema.title, resumo: tema.summary, contexto: await contextoDoTema(db, sala.topicSlug, e.nodeId) }, N_INDIVIDUAL, gen,
  );
  if (!perguntas) return { ok: false, reason: "modelo" };
  const row = await db.testeSala.create({
    data: {
      salaId: sala.id, nodeId: e.nodeId, tipo: "individual", participantes: [e.userId], status: "em_andamento", prontos: [],
      perguntas: perguntas.map((texto) => ({ texto, paraId: e.userId })), respostas: [], notas: [], comentarios: [], createdAt: agora,
    },
  });
  return { ok: true, teste: testeDTO(row) };
}

export async function responderTesteIndividual(
  db: DbColetivo, e: { salaId: string; userId: string; testeId: string; resposta: string }, deps: Deps, gen: Gen, efeitos: Efeitos,
): Promise<{ ok: true; teste: TesteSalaDTO; nota: number; comentario: string; fim?: { aprovado: boolean; soma: number } } | { ok: false; reason: Falha }> {
  const sala = await salaDoUsuario(db, e.salaId, e.userId);
  if (!sala || !oid(e.testeId)) return { ok: false, reason: "not_found" };
  const resposta = String(e.resposta ?? "").trim();
  if (!resposta || resposta.length > 1_500) return { ok: false, reason: "invalid" };
  const t = await db.testeSala.findFirst({ where: { id: e.testeId, salaId: sala.id, tipo: "individual", status: "em_andamento", participantes: { has: e.userId } } });
  if (!t) return { ok: false, reason: "not_found" };
  const agora = agoraDe(deps);
  if (vencido(t, agora)) {
    await db.testeSala.updateMany({ where: { id: t.id, status: "em_andamento" }, data: { status: "expirado", encerradoEm: agora } });
    return { ok: false, reason: "not_found" };
  }
  const ps = perguntasDe(t);
  const i = t.notas.length;
  if (i >= ps.length) return { ok: false, reason: "not_found" };
  const { states } = await deps.progresso(e.userId, sala.topicSlug);
  const no = states.find((s) => s.id === t.nodeId);
  const av = await avaliarRespostaTema({ topico: sala.topico, tema: no?.title ?? t.nodeId, resumo: no?.summary ?? "", pergunta: ps[i].texto, resposta }, gen);
  if (!av) return { ok: false, reason: "modelo" };
  const notas = [...t.notas, av.nota];
  const fim = notas.length >= ps.length ? resultadoIndividual(notas) : null;
  const data: Record<string, unknown> = { notas, respostas: [...t.respostas, resposta], comentarios: [...t.comentarios, av.comentario] };
  if (fim) { data.status = fim.aprovado ? "aprovado" : "reprovado"; data.encerradoEm = agora; }
  const gravou = await db.testeSala.updateMany({ where: { id: t.id, status: "em_andamento", notas: { equals: t.notas } }, data });
  if (!gravou.count) return { ok: false, reason: "repetir" };   // outra aba respondeu esta pergunta primeiro
  const depois = { ...t, ...data } as TesteRow;
  if (fim?.aprovado) await aoAprovarIndividual(db, { salaId: sala.id, userId: e.userId, nodeId: t.nodeId }, deps, efeitos).catch(() => undefined);
  return { ok: true, teste: testeDTO(depois), nota: av.nota, comentario: av.comentario, ...(fim ? { fim } : {}) };
}

// ───────────────────────────── gancho do coletivo ─────────────────────────────
/**
 * Alguém passou no individual do tema: se outra pessoa da sala também passou, abre (ou completa) UM teste coletivo
 * "aguardando" do tema, e o Examiner chama no canal da turma. Ninguém espera ninguém: o coletivo não trava nada.
 */
export async function aoAprovarIndividual(db: DbColetivo, e: { salaId: string; userId: string; nodeId: string }, deps: Deps, efeitos: Efeitos): Promise<void> {
  const sala = await db.salaColetiva.findUnique({ where: { id: e.salaId } });
  if (!sala) return;
  const agora = agoraDe(deps);
  const testes = await expirarVencidos(db, await db.testeSala.findMany({ where: { salaId: sala.id, nodeId: e.nodeId } }), agora);
  const daSala = new Set(participantesDa(sala));
  const nomes = deps.pessoas ? await deps.pessoas([...daSala]).catch(() => new Map()) : new Map();
  const nome = (id: string) => nomes.get(id)?.nome || "alguém";

  const esperando = testes.find((t) => t.tipo === "coletivo" && t.status === "aguardando");
  if (esperando) {
    if (esperando.participantes.includes(e.userId) || esperando.participantes.length >= 4) return;
    await db.testeSala.updateMany({ where: { id: esperando.id, status: "aguardando" }, data: { participantes: { push: e.userId } } });
    await efeitos.falar(sala.canalId, `${nome(e.userId)} também dominou este tema e entrou no teste coletivo. Quando estiverem aqui, escrevam **pronto**.`);
    return;
  }
  if (testes.some((t) => t.tipo === "coletivo" && t.status === "em_andamento")) return;   // o próximo que aprovar abre outro

  const aprovaramTema = testes
    .filter((t) => t.tipo === "individual" && t.status === "aprovado" && daSala.has(t.participantes[0]))
    .map((t) => ({ userId: t.participantes[0], em: new Date(t.encerradoEm ?? t.createdAt) }));
  const validaram = new Set(testes.flatMap((t) => t.tipo === "coletivo" && t.status === "encerrado"
    ? Object.entries((t.resultado ?? {}) as Record<string, { aprovado?: boolean }>).filter(([, r]) => r?.aprovado).map(([id]) => id)
    : []));
  const participantes = escolherParticipantes({ quemAprovou: e.userId, aprovaramTema, validaram });
  if (participantes.length < 2) return;
  await db.testeSala.create({
    data: {
      salaId: sala.id, nodeId: e.nodeId, tipo: "coletivo", participantes, status: "aguardando", prontos: [],
      perguntas: [], respostas: [], notas: [], comentarios: [], createdAt: agora,
    },
  });
  const { states } = await deps.progresso(e.userId, sala.topicSlug).catch(() => ({ states: [] as SkillNodeState[] }));
  const tema = states.find((s) => s.id === e.nodeId)?.title ?? "este tema";
  await efeitos.falar(sala.canalId,
    `Teste coletivo de **${tema}**: ${participantes.map(nome).join(" e ")} dominaram o tema. ` +
    `Quando estiverem aqui, cada um escreva **pronto** e eu começo — ${POR_PESSOA_COLETIVO} perguntas pra cada um, pelo nome.`);
}

// ───────────────────────────── blocos da turma ─────────────────────────────
export async function blocosDaSala(db: DbColetivo, salaId: string, nodeId: string) {
  return db.blocoSala.findMany({ where: { salaId, nodeId }, orderBy: { createdAt: "asc" }, take: 100 });
}

export async function acrescentarBloco(
  db: DbColetivo, e: { salaId: string; userId: string; nodeId: string; tipo: string; conteudo: string; largura?: number },
): Promise<{ ok: true; id: string } | { ok: false; reason: "not_found" | "invalid" }> {
  const sala = await salaDoUsuario(db, e.salaId, e.userId);
  if (!sala) return { ok: false, reason: "not_found" };
  const conteudo = String(e.conteudo ?? "").trim();
  if (!conteudo || conteudo.length > MAX_BLOCO || (e.tipo !== "nota" && e.tipo !== "da-conversa") || typeof e.nodeId !== "string" || !e.nodeId) {
    return { ok: false, reason: "invalid" };
  }
  const largura = e.largura === 2 || e.largura === 3 ? e.largura : 1;
  const row = await db.blocoSala.create({ data: { salaId: sala.id, nodeId: e.nodeId, autorId: e.userId, tipo: e.tipo, conteudo, largura } });
  await db.salaColetiva.updateMany({ where: { id: sala.id }, data: { updatedAt: new Date() } }).catch(() => undefined);
  return { ok: true, id: row.id };
}
