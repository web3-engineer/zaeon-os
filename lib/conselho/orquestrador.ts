/**
 * lib/conselho/orquestrador.ts — o Orquestrador do Conselho (§6.A). Ele não fala no debate: monta a pauta e conduz.
 *
 *   iniciarConselho(estudoId)          ← SÓ as 2 rotas da Sala (enfileira; nunca atrasa a resposta)
 *     job "montar":  Ficha → referências → montarConselho → ConselhoEstudo ativo → abre os níveis 1–3
 *     job "no":      pauta → (opções) → reunião → voto → registro → nó decidido + ata + eventos
 *   avancarArvore(estudoId, gatilho)   ← os eventos do estudo (C6) e o veto
 *
 * L1: a ÚNICA escrita do conselho no estudo é arquivo próprio, com origem "conselho" (a ata) e o nó das atas.
 * Banco, modelo, rede e relógio entram por `deps`.
 */
import { criarArquivo, salvarArvore, type EstudoDb, type EstudoRow } from "@/lib/estudo/server";
import { validarArvore } from "@/lib/estudo/arvore";
import { ehDominio } from "@/lib/estudo/gerador/tipos";
import { deliberar, type Pessoa } from "@/lib/reuniao/deliberar";
import type { EventoReuniao, Membro, Mensagem, Opcao, Orcamento } from "@/lib/reuniao/tipos";
import type { Registro } from "@/lib/reuniao/registro";
import { placarEmTexto, type Voto } from "@/lib/reuniao/voto";
import { normalizarLedger, promptLedger } from "@/lib/reuniao/ledger";
import { corpoDaPauta } from "@/lib/reuniao/prompts";
import { interpretarEstudo, type DepsFicha, type Ficha } from "./ficha";
import { ESPECIALISTAS, montarConselho } from "./especialistas";
import { referenciaDaFamilia, referenciaPorId, type Referencia } from "./referencias";
import { systemDoMembro, systemDoPI } from "./leis";
import { garantirNoDoConselho, gerarOpcoes, niveisParaAbrir, pautaDoNo, primeiroNivel, ROTULO_NIVEL, nivelDe, type GatilhoArvore } from "./arvore";
import { conselhoOn, rodadasDoConselho, tetoPorEstudoDia, tetoPorNo, CONSELHOS_POR_PESSOA_DIA } from "./flag";
import { EV_CONSELHO_ESTADO, EV_CONSELHO_FALA, EV_CONSELHO_NO, EV_CONSELHO_VOTO, wireEstado, wireFala, wireNo, wireVoto } from "./wire";
import { ehUnico, fichaDe, membrosDe, opcoesDe, registroDe, type ChamadasHoje, type ConselhoDb, type ConselhoRow, type MembroGuardado, type NoRow, type RegistroGuardado } from "./server";
import type { MemoriaConselho } from "./memoria";

type Env = Record<string, string | undefined>;
import { livroDoCiclo } from "./ciclo";
/** C9: o teto do texto de comportamento que entra no system de um membro */
export const COMPORTAMENTO_MAX = 800;
export const PI = "zaeon";

export type JobConselho = { estudoId: string; tipo: "montar" } | { estudoId: string; tipo: "no"; ciclo: number; nivel: number };
export type ModeloConselho = {
  /** Uma fala (texto livre). `forte` = PI; `barato` = membros. */
  texto(a: { tier: "barato" | "forte"; system: string; mensagens: Mensagem[]; agentKey: string; userId: string; fase: string }): Promise<string>;
  /** Uma resposta em JSON (ledger, ideias, opções, registro, Ficha). */
  json(a: { tier: "barato" | "forte"; system: string; user: string; agentKey: string; userId: string; fase: string }): Promise<unknown>;
};
export type DepsOrq = {
  db: ConselhoDb;
  modelo: ModeloConselho;
  agora(): number;
  env?: Env;
  publicar(estudoId: string, evento: string, payload: unknown): Promise<void>;
  buscar: DepsFicha["buscar"];
  /** O system da persona (da casa ou mentor) e o nome que a tela mostra. */
  persona(agentKey: string): string;
  nomeDe(agentKey: string): string;
  enfileirar(job: JobConselho): Promise<unknown>;
  /** C4: a memória do conselho (ausente = sem memória, tudo funciona). */
  memoria?: MemoriaConselho;
  /** C6: chamado quando o conselho fica ativo (adota cada pessoa do estudo). */
  aoAtivar?(estudoId: string): Promise<void>;
  /** C6: chamado quando um nó é decidido (reavalia os gatilhos que ficaram esperando). */
  aoDecidir?(estudoId: string, no: NoRow): Promise<void>;
  /** C9: o `comportamento` que o dono da plataforma configurou para cada agente (AgentProfile). Ausente = o padrão. */
  comportamentoDe?(agentKeys: string[]): Promise<Record<string, string>>;
};

/**
 * O ÚNICO ponto de entrada da Sala. Flag desligada = nenhuma escrita. Só enfileira: nunca atrasa a rota.
 * (Um teste de fonte garante que isto não é chamado a partir do chat.)
 */
export async function iniciarConselho(estudoId: string, env: Env = process.env): Promise<"desligado" | "fila" | "inline"> {
  if (!conselhoOn(env) || !estudoId) return "desligado";
  const { enfileirarConselho } = await import("@/lib/queue/estudoConselho");
  return enfileirarConselho({ estudoId, tipo: "montar" });
}

export const diaDe = (agora: number): string => new Date(agora).toISOString().slice(0, 10);
export function chamadasDeHoje(c: Pick<ConselhoRow, "chamadasHoje">, agora: number): number {
  const h = c.chamadasHoje as ChamadasHoje | null;
  return h && h.dia === diaDe(agora) && Number.isFinite(h.n) ? h.n : 0;
}

/**
 * O contador do dia a gravar: relê o conselho NA HORA (outro processo — web inline × worker — pode ter somado enquanto este nó
 * rodava) e soma o que este gastou. Não é atômico, mas a janela cai de minutos para milissegundos.
 */
export async function contadorDoDia(d: Pick<DepsOrq, "db">, estudoId: string, agora: number, gasto: number): Promise<ChamadasHoje> {
  const fresco = await d.db.conselhoEstudo.findUnique({ where: { estudoId } }).catch(() => null);
  return { dia: diaDe(agora), n: (fresco ? chamadasDeHoje(fresco, agora) : 0) + gasto };
}

function resumoDaArvore(e: EstudoRow): string {
  let arvore: ReturnType<typeof validarArvore> = [];
  try { arvore = validarArvore(e.arvore); } catch { /* vazia */ }
  return arvore.map((m, i) => `${i + 1}. ${m.titulo}\n${m.filhos.filter((l) => l.tipo === "licao").map((l, j) => `   ${i + 1}.${j + 1} ${l.titulo}`).join("\n")}`).join("\n");
}
const objetivosDe = (e: EstudoRow): string[] => {
  const o = (e.geracao as { objetivos?: Record<string, unknown> } | null)?.objetivos;
  return o && typeof o === "object" ? Object.values(o).filter((x): x is string => typeof x === "string").slice(0, 8) : [];
};

export async function pessoasDoEstudo(db: ConselhoDb, e: EstudoRow): Promise<Pessoa[]> {
  const membros = await db.estudoMembro.findMany({ where: { estudoId: e.id } }).catch(() => []);
  const ids = [...new Set([e.ownerId, ...membros.map((m) => m.userId)])];
  const nomes = new Map((await db.user.findMany({ where: { id: { in: ids } }, select: { id: true, name: true } }).catch(() => [])).map((u) => [u.id, u.name]));
  return ids.map((userId) => ({ userId, nome: (nomes.get(userId) ?? "").trim().split(/\s+/)[0] || undefined }));
}

/** job "montar": a Ficha, as referências e quem senta. Idempotente: conselho já ativo só reabre o que falta. */
export async function montar(d: DepsOrq, estudoId: string): Promise<"sem_estudo" | "desligado" | "ativo" | "teto_pessoa"> {
  if (!conselhoOn(d.env)) return "desligado";
  const estudo = await d.db.estudo.findUnique({ where: { id: estudoId } });
  if (!estudo) return "sem_estudo";
  let c = await d.db.conselhoEstudo.findUnique({ where: { estudoId } });
  if (!c) {
    // teto por PESSOA: criar estudo é barato, um conselho não — o 6º estudo do dia fica sem conselho (não há nova tentativa)
    const dele = await (d.db as unknown as { estudo: { findMany(a: unknown): Promise<{ id: string }[]> } }).estudo.findMany({ where: { ownerId: estudo.ownerId, createdAt: { gte: new Date(d.agora() - 24 * 3600_000) } }, select: { id: true } }).catch(() => []);
    const abertos = dele.length ? await (d.db as unknown as { conselhoEstudo: { count(a: unknown): Promise<number> } }).conselhoEstudo.count({ where: { estudoId: { in: dele.map((e) => e.id) } } }).catch(() => 0) : 0;
    if (abertos >= CONSELHOS_POR_PESSOA_DIA) return "teto_pessoa";
    try { c = await d.db.conselhoEstudo.create({ data: { estudoId, refIds: [], membros: [], ciclo: 1, nivelAtual: 0, estado: "montando" } }); }
    catch (e) { if (!ehUnico(e)) throw e; c = await d.db.conselhoEstudo.findUnique({ where: { estudoId } }); }
  }
  if (!c) return "sem_estudo";
  if (c.estado !== "ativo") {
    const dominio = ehDominio(estudo.dominio) ? estudo.dominio : undefined;
    let ficha: Ficha;
    try {
      ficha = await interpretarEstudo(
        { titulo: estudo.titulo, objetivos: objetivosDe(estudo), dominio, arvoreResumo: resumoDaArvore(estudo) },
        { buscar: d.buscar, gerar: async <T,>(system: string, user: string) => (await d.modelo.json({ tier: "forte", system, user, agentKey: PI, userId: estudo.ownerId, fase: "conselho-ficha" })) as T },
      );
    } catch (e) {
      await d.db.conselhoEstudo.update({ where: { estudoId }, data: { estado: "falhou", chamadasHoje: await contadorDoDia(d, estudoId, d.agora(), 1) } }); // a tentativa custou: conta no dia
      throw e;
    }
    const refs = ficha.referencias.map((r) => referenciaPorId(r.refId)).filter((r): r is Referencia => !!r);
    const usadas = refs.length ? refs : [referenciaDaFamilia(dominio ?? "geral")];
    const { membros } = montarConselho(usadas, ficha);
    const guardados: MembroGuardado[] = membros.map((m) => ({ papel: m.papel, agentKey: m.agentKey, tier: m.tier }));
    await d.db.conselhoEstudo.update({ where: { estudoId }, data: { ficha, refIds: usadas.map((r) => r.id), membros: guardados, estado: "ativo", chamadasHoje: { dia: diaDe(d.agora()), n: chamadasDeHoje(c, d.agora()) + 1 } } });
    await d.aoAtivar?.(estudoId).catch((e) => console.warn("[conselho] aoAtivar falhou:", estudoId, (e as Error)?.message));
  }
  await avancarArvore(d, estudoId, "criado");
  return "ativo";
}

/** Abre os níveis que o gatilho pede (sem pular, sem reabrir) e enfileira o primeiro deles. */
export async function avancarArvore(
  d: DepsOrq, estudoId: string, gatilho: GatilhoArvore, o: { nivel?: number } = {},
): Promise<{ ciclo: number; niveis: number[] }> {
  const nada = { ciclo: 0, niveis: [] as number[] };
  if (!conselhoOn(d.env)) return nada;
  const c = await d.db.conselhoEstudo.findUnique({ where: { estudoId } });
  if (!c || c.estado !== "ativo") return nada;
  const nos = await d.db.conselhoNo.findMany({ where: { estudoId } });
  const decididos = nos.filter((n) => n.ciclo === c.ciclo && n.estado === "decidido").map((n) => n.nivel);
  const r = niveisParaAbrir(gatilho, { ciclo: c.ciclo, nivelAtual: gatilho === "veto" ? o.nivel ?? 0 : c.nivelAtual, nosDecididos: decididos });
  if (!r.niveis.length) return r;
  if (r.ciclo !== c.ciclo) await d.db.conselhoEstudo.update({ where: { estudoId }, data: { ciclo: r.ciclo } });
  for (const nivel of r.niveis) {
    if (nos.some((n) => n.ciclo === r.ciclo && n.nivel === nivel)) continue;
    try { await d.db.conselhoNo.create({ data: { estudoId, ciclo: r.ciclo, nivel, pauta: {}, estado: "aberto", chamadas: 0 } }); }
    catch (e) { if (!ehUnico(e)) throw e; }
  }
  await d.enfileirar({ estudoId, tipo: "no", ciclo: r.ciclo, nivel: r.niveis[0] });
  return r;
}

export type ResultadoNo = "decidido" | "humano" | "ja" | "espera" | "teto_dia" | "sem_conselho" | "desligado";
const PRONTOS = new Set(["decidido", "humano"]);

/** O que o conselho já decidiu neste estudo, do mais antigo ao mais novo (entra na pauta como resumo anterior). */
export function livroDosNos(nos: NoRow[]): string[] {
  return nos.filter((n) => n.estado === "decidido" && registroDe(n))
    .sort((a, b) => a.ciclo - b.ciclo || a.nivel - b.nivel)
    .map((n) => {
      const r = registroDe(n)!;
      const escolhida = opcoesDe(n).find((x) => x.id === r.escolhida);
      return `Ciclo ${n.ciclo}, nível ${n.nivel} (${ROTULO_NIVEL[nivelDe(n.nivel)]}): ${escolhida ? `decidido "${escolhida.titulo}". ` : ""}${r.motivo} Consenso: ${r.consenso}`.trim();
    }).slice(-6);
}

export function ataEmMarkdown(a: {
  nivel: number; ciclo: number; titulo: string; resumo: string; votos: Voto[]; opcoes: Opcao[]; registro: Registro;
  nome: (agentKey: string) => string; pessoas: Pessoa[]; chamadas: number;
}): string {
  const escolhida = a.opcoes.find((o) => o.id === a.registro.escolhida);
  const quem = (id: string) => a.pessoas.find((p) => p.userId === id)?.nome ?? "Você";
  return [
    `# Ata do Conselho — ${a.titulo}`,
    `_Ciclo ${a.ciclo} · nível ${a.nivel} · encerrada por: ${a.registro.encerradaPor} · ${a.chamadas} chamadas_`,
    a.resumo.trim(),
    a.opcoes.length ? `## Opções debatidas\n${a.opcoes.map((o) => `- **(${o.id}) ${o.titulo}**${o.id === a.registro.escolhida ? " ← escolhida" : ""}: ${o.racional}`).join("\n")}` : "",
    a.votos.length ? `## Votação\n${a.votos.map((v) => `- ${a.nome(v.agentKey)}: **${v.valor}**${v.opcaoId ? ` (${v.opcaoId})` : ""} — ${v.justificativa}`).join("\n")}` : "",
    `## Decisão\n${escolhida ? `Opção escolhida: **${escolhida.titulo}**.\n\n` : ""}${a.registro.motivo}\n\nConsenso: ${a.registro.consenso}`,
    `## Próximo passo de cada pessoa\n${a.registro.passos.map((p) => `- **${quem(p.userId)}**: ${p.passo} — onde: ${p.onde} — prazo sugerido: ${p.prazoDias} dia${p.prazoDias === 1 ? "" : "s"}`).join("\n")}`,
    a.registro.hipoteses.length ? `## Hipóteses (sem fonte conferida)\n${a.registro.hipoteses.map((h) => `- ${h}`).join("\n")}` : "",
  ].filter(Boolean).join("\n\n");
}

/** Grava a ata como arquivo do estudo (origem "conselho", autor = dono). Idempotente pela chave. */
async function gravarAta(d: DepsOrq, estudo: EstudoRow, no: NoRow, conteudo: string): Promise<string | null> {
  const edb = d.db as unknown as EstudoDb;
  let noId: string | null = null;
  for (let tentativa = 0; tentativa < 3 && !noId; tentativa++) {
    const atual = tentativa === 0 ? estudo : await d.db.estudo.findUnique({ where: { id: estudo.id } });
    if (!atual) return null;
    const g = garantirNoDoConselho(atual.arvore);
    if (!g.noId) return null;
    if (!g.mudou) { noId = g.noId; break; }
    const s = await salvarArvore(edb, estudo.id, atual.ownerId, { arvore: g.arvore, rev: atual.rev });
    if (s.ok) noId = g.noId; else if (s.motivo !== "conflito") return null;
  }
  if (!noId) return null;
  const r = await criarArquivo(edb, {
    estudoId: estudo.id, noId, nome: `ata-ciclo-${no.ciclo}-nivel-${no.nivel}.md`, tipo: "texto", conteudo,
    origem: "conselho", autorId: estudo.ownerId, chave: `conselho:${no.ciclo}:${no.nivel}`,
  });
  return r.ok ? r.id : null;
}

/** job "no": debate UM nível. Idempotente; nunca pula nível; respeita os tetos (L7). Lança ⇒ a fila tenta de novo. */
export async function rodarNo(d: DepsOrq, estudoId: string, ciclo: number, nivel: number): Promise<ResultadoNo> {
  if (!conselhoOn(d.env)) return "desligado";
  const [c, estudo] = await Promise.all([d.db.conselhoEstudo.findUnique({ where: { estudoId } }), d.db.estudo.findUnique({ where: { id: estudoId } })]);
  const ficha = c && fichaDe(c);
  if (!c || !estudo || !ficha || c.estado !== "ativo") return "sem_conselho";
  const nos = await d.db.conselhoNo.findMany({ where: { estudoId } });
  const no = nos.find((n) => n.ciclo === ciclo && n.nivel === nivel);
  if (!no) return "sem_conselho";
  if (PRONTOS.has(no.estado)) return "ja";
  // nunca pula: o nível anterior do ciclo precisa estar decidido
  if (nivel > primeiroNivel(ciclo) && !nos.some((n) => n.ciclo === ciclo && n.nivel === nivel - 1 && n.estado === "decidido")) return "espera";

  const agora = d.agora();
  const hoje = chamadasDeHoje(c, agora);
  const tetoDia = tetoPorEstudoDia(d.env);
  if (hoje >= tetoDia) return "teto_dia"; // o nó fica como está; retoma no dia seguinte
  let gasto = 0;
  const teto = Math.min(tetoPorNo(d.env), tetoDia - hoje);
  // o brainstorm do nível 3 (2 chamadas por membro) conta no teto do DIA, não no do nó: o teto do nó foi medido para o debate
  let folga = 0;
  const orcamento: Orcamento = { restante: () => Math.min(teto + folga, tetoDia - hoje) - gasto, gastar: (n) => { gasto += n; } };

  const vetos = registroDe(no)?.vetados ?? [];
  const veto = no.estado === "vetado" ? vetos[vetos.length - 1]?.motivo : undefined;
  const ref = referenciaPorId(c.refIds?.[0] ?? "") ?? referenciaDaFamilia(ehDominio(estudo.dominio) ? estudo.dominio : "geral");
  const guardados = membrosDe(c);
  const dono = estudo.ownerId;

  // eventos e falas saem em ordem: uma fila de promessas (o `emitir` da reunião é síncrono)
  let fio: Promise<unknown> = Promise.resolve();
  const depois = (f: () => Promise<unknown>) => { fio = fio.then(f).catch((e) => console.warn("[conselho] evento falhou:", estudoId, (e as Error)?.message)); };
  const publicar = (evento: string, payload: unknown) => depois(() => d.publicar(estudoId, evento, payload));
  const marcar = async (data: Record<string, unknown>) => d.db.conselhoNo.update({ where: { id: no.id }, data });

  try {
    await d.db.conselhoFala.deleteMany({ where: { noId: no.id } }); // re-tentativa: o debate recomeça limpo
    await marcar({ estado: "debatendo" });
    publicar(EV_CONSELHO_NO, wireNo({ ...no, estado: "debatendo" }));

    const livro = livroDoCiclo(livroDosNos(nos), nos, ciclo, nivel); // C9: ciclo novo abre com o que o lançamento decidiu
    const memoriaDoEstudo = (await d.memoria?.lerLivro({ estudoId, donoId: dono, refId: ref.id }).catch(() => "")) ?? "";
    const pi: Membro = { agentKey: PI, nome: d.nomeDe(PI), papel: "quem conduz", system: systemDoPI(d.persona(PI), memoriaDoEstudo) };
    const membros: Membro[] = [];
    const comportamentos = (await d.comportamentoDe?.(guardados.map((g) => g.agentKey)).catch(() => ({} as Record<string, string>))) ?? {};
    for (const g of guardados) {
      const base = ESPECIALISTAS[g.papel];
      if (!base) continue;
      const esp = comportamentos[g.agentKey]?.trim() ? { ...base, comportamento: comportamentos[g.agentKey].trim().slice(0, COMPORTAMENTO_MAX) } : base;
      const caderno = (await d.memoria?.lerCaderno({ estudoId, donoId: dono, agentKey: g.agentKey }).catch(() => "")) ?? "";
      membros.push({
        agentKey: g.agentKey, nome: d.nomeDe(g.agentKey), papel: esp.rotulo,
        system: systemDoMembro(d.persona(g.agentKey), esp, [memoriaDoEstudo, caderno && `O que VOCÊ já defendeu neste estudo:\n${caderno}`].filter(Boolean).join("\n\n")),
      });
    }
    const system = new Map([pi, ...membros].map((m) => [m.agentKey, m.system]));
    const pauta = pautaDoNo(ref, nivel, ficha, livro, veto);
    const contexto = `${pauta.contexto.join("\n\n")}\n\n${corpoDaPauta(pauta)}`;

    // opções: brainstorm no nível 3; do 4 em diante o PI propõe.
    // O brainstorm custa 2 chamadas por membro e roda ANTES do debate: só participa quem cabe no que resta do dia
    // (sobra 1 para o PI). Com menos de 2 participantes não há brainstorm: o nó espera o dia seguinte.
    const cabemNoDia = Math.floor((tetoDia - hoje - 1) / 2);
    if (nivel === 3 && membros.length >= 2 && cabemNoDia < 2) { await marcar({ estado: no.estado === "vetado" ? "vetado" : "aberto" }); return "teto_dia"; }
    const { opcoes, chamadas: chamadasOpcoes } = await gerarOpcoes({ nivel, membros: membros.slice(0, nivel === 3 ? Math.max(cabemNoDia, 0) : membros.length).map((m) => m.agentKey), seed: estudoId }, {
      propor: (k, prompt) => d.modelo.json({ tier: "barato", system: system.get(k)!, user: `${contexto}\n\n${prompt}`, agentKey: k, userId: dono, fase: "conselho-ideia" }),
      ranquear: (k, prompt) => d.modelo.json({ tier: "barato", system: system.get(k)!, user: `${contexto}\n\n${prompt}`, agentKey: k, userId: dono, fase: "conselho-ranking" }),
      propostaDoPI: (prompt) => d.modelo.json({ tier: "forte", system: pi.system, user: `${contexto}\n\n${prompt}`, agentKey: PI, userId: dono, fase: "conselho-pi" }),
    });
    orcamento.gastar(chamadasOpcoes);
    if (chamadasOpcoes > 1) folga = chamadasOpcoes;
    if (opcoes.length) pauta.opcoes = opcoes;
    await marcar({ pauta, opcoes });

    const pessoas = await pessoasDoEstudo(d.db, estudo);
    const emitir = (e: EventoReuniao) => {
      if (e.tipo === "estado") publicar(EV_CONSELHO_ESTADO, wireEstado(e.agentKey, d.nomeDe(e.agentKey), e.estado, no.id));
      else if (e.tipo === "fala") {
        const f = e.fala;
        depois(() => d.db.conselhoFala.create({ data: { noId: no.id, estudoId, quem: f.quem, papel: f.papel, rodada: f.rodada, texto: f.texto } }));
        publicar(EV_CONSELHO_FALA, wireFala(no.id, nivel, f));
      } else if (e.tipo === "voto") publicar(EV_CONSELHO_VOTO, wireVoto(no.id, e.voto.agentKey, e.voto.valor));
    };
    const r = await deliberar({ pi, membros, pauta, rodadas: rodadasDoConselho(d.env), pessoas }, {
      falar: (quem, mensagens, o) => {
        const m = quem === "critico" ? null : quem;
        return d.modelo.texto({ tier: o.papel === "pi" ? "forte" : "barato", system: m?.system ?? "", mensagens, agentKey: m?.agentKey ?? "critico", userId: dono, fase: o.papel === "pi" ? "conselho-pi" : "conselho-fala" });
      },
      ledger: async (historico, rodada) => normalizarLedger(await d.modelo.json({ tier: "barato", system: "Você audita reuniões e responde só em JSON.", user: promptLedger(historico, rodada), agentKey: "sistema", userId: dono, fase: "conselho-ledger" })),
      registrar: (p, mensagens) => d.modelo.json({ tier: "forte", system: p.system, user: mensagens.map((m) => m.text).join("\n\n"), agentKey: PI, userId: dono, fase: "conselho-pi" }),
      orcamento, emitir,
    });
    await fio;
    if (!r.registro) throw new Error("registro_invalido"); // L3: sem 1 passo por pessoa o nó não fecha

    const registro: RegistroGuardado = { ...r.registro, ...(vetos.length ? { vetados: vetos } : {}) };
    const estado = r.encerradaPor === "bloqueio" ? "humano" : "decidido";
    const ata = ataEmMarkdown({ nivel, ciclo, titulo: pauta.titulo, resumo: r.reuniao.resumo, votos: r.votos, opcoes, registro: r.registro, nome: d.nomeDe, pessoas, chamadas: gasto })
      + (estado === "humano" ? `\n\n> O conselho não chegou a um acordo (${placarEmTexto(r.apuracao.placar)}). A decisão deste nível fica com quem é dono do estudo.` : "");
    const ataArquivoId = await gravarAta(d, estudo, no, ata).catch((e) => { console.warn("[conselho] ata não gravada:", estudoId, (e as Error)?.message); return null; });
    const salvo = await marcar({ estado, registro, encerradaPor: r.encerradaPor, chamadas: gasto, ataArquivoId });
    await d.db.conselhoEstudo.update({ where: { estudoId }, data: { nivelAtual: nivel, chamadasHoje: await contadorDoDia(d, estudoId, agora, gasto) } });
    await d.memoria?.aoDecidir({ estudoId, donoId: dono, nivel, ciclo, resumo: r.reuniao.resumo, falas: r.reuniao.falas, registro: r.registro })
      .catch((e) => console.warn("[conselho] memória não gravada:", estudoId, (e as Error)?.message));
    await d.publicar(estudoId, EV_CONSELHO_NO, wireNo({ ...no, estado }, r.registro.escolhida)).catch(() => undefined);

    if (estado === "decidido") {
      const proximo = nos.find((n) => n.ciclo === ciclo && n.nivel === nivel + 1 && !PRONTOS.has(n.estado));
      if (proximo) await d.enfileirar({ estudoId, tipo: "no", ciclo, nivel: nivel + 1 });
      await d.aoDecidir?.(estudoId, salvo).catch((e) => console.warn("[conselho] aoDecidir falhou:", estudoId, (e as Error)?.message));
    }
    return estado;
  } catch (e) {
    await fio;
    const motivo = `erro: ${((e as Error)?.message ?? "desconhecido").slice(0, 200)}`;
    await marcar({ estado: "falhou", encerradaPor: motivo, chamadas: gasto }).catch(() => undefined);
    await d.db.conselhoEstudo.update({ where: { estudoId }, data: { chamadasHoje: await contadorDoDia(d, estudoId, agora, gasto) } }).catch(() => undefined);
    await d.publicar(estudoId, EV_CONSELHO_NO, wireNo({ ...no, estado: "falhou" })).catch(() => undefined);
    throw e;
  }
}

/** Um job da fila `estudo-conselho`. */
export function processarJob(d: DepsOrq, job: JobConselho): Promise<unknown> {
  return job.tipo === "montar" ? montar(d, job.estudoId) : rodarNo(d, job.estudoId, job.ciclo, job.nivel);
}

/** Nós que ficaram para trás (teto do dia, processo caiu, falha antiga): quem abre o painel ou o tick retoma. */
export const RETOMAR_FALHA_MS = 10 * 60_000, RETOMAR_DEBATE_MS = 20 * 60_000, MONTAR_POR_DIA = 5;

/**
 * Depois que o DONO decide um nó que o conselho deixou para ele: o Livro ganha a decisão, o próximo nível do lote
 * anda e os gatilhos que ficaram esperando são reavaliados (igual a um nó decidido pelo conselho).
 */
export async function aposDecisaoDoDono(d: DepsOrq, estudoId: string, noId: string): Promise<void> {
  if (!conselhoOn(d.env)) return;
  const [no, estudo] = await Promise.all([d.db.conselhoNo.findUnique({ where: { id: noId } }), d.db.estudo.findUnique({ where: { id: estudoId } })]);
  const r = no && registroDe(no);
  if (!no || !estudo || no.estudoId !== estudoId || no.estado !== "decidido" || !r) return;
  const escolhida = opcoesDe(no).find((x) => x.id === r.escolhida);
  const porque = (r as { decididoPorHumano?: { motivo?: string } }).decididoPorHumano?.motivo ?? "";
  const resumo = `O conselho não chegou a um acordo neste nível. Quem é dono do estudo decidiu${escolhida ? `: "${escolhida.titulo}"` : ""}. Motivo: ${porque}`.trim();
  await d.memoria?.aoDecidir({ estudoId, donoId: estudo.ownerId, nivel: no.nivel, ciclo: no.ciclo, resumo, falas: [], registro: r })
    .catch((e) => console.warn("[conselho] memória não gravada:", estudoId, (e as Error)?.message));
  await retomarPendentes(d, estudoId);
  await d.aoDecidir?.(estudoId, no).catch((e) => console.warn("[conselho] aoDecidir falhou:", estudoId, (e as Error)?.message));
}
export async function retomarPendentes(d: DepsOrq, estudoId: string): Promise<number> {
  if (!conselhoOn(d.env)) return 0;
  const c = await d.db.conselhoEstudo.findUnique({ where: { estudoId } });
  if (!c) return 0;
  const agora = d.agora();
  if (c.estado === "montando" || c.estado === "falhou") {
    if (agora - new Date(c.updatedAt).getTime() < RETOMAR_FALHA_MS) return 0;
    if (chamadasDeHoje(c, agora) >= MONTAR_POR_DIA) return 0; // montar que falha não é re-tentado sem fim a cada abertura do painel
    await d.enfileirar({ estudoId, tipo: "montar" });
    return 1;
  }
  if (c.estado !== "ativo") return 0;
  const nos = (await d.db.conselhoNo.findMany({ where: { estudoId } })).filter((n) => n.ciclo === c.ciclo).sort((a, b) => a.nivel - b.nivel);
  const idade = (n: NoRow) => agora - new Date(n.updatedAt).getTime();
  const parado = nos.find((n) => !PRONTOS.has(n.estado));
  if (!parado) return 0;
  const pode = parado.estado === "aberto" || parado.estado === "vetado"
    || (parado.estado === "falhou" && idade(parado) >= RETOMAR_FALHA_MS)
    || (parado.estado === "debatendo" && idade(parado) >= RETOMAR_DEBATE_MS);
  if (!pode) return 0;
  await d.enfileirar({ estudoId, tipo: "no", ciclo: parado.ciclo, nivel: parado.nivel });
  return 1;
}
