/**
 * lib/notificacoes/central.ts — as NOTIFICAÇÕES do Perfil (#914). PURO.
 *
 * Reaproveita o sino do escritório (lib/canal/sino.ts) para todas as interações do usuário:
 *   - "amizade"    → pedido de amizade (ConnectionRequest);
 *   - "escritorio" → convite do Escritório (CanalConvite) — as frases são as do próprio sino;
 *   - "board"      → convite para um board compartilhado (ConviteBoard);
 *   - "sala"       → convite para um estudo da sala nova (ConviteEstudo).
 * A lista: recebidos pendentes (pedem Aceitar / Recusar) primeiro, depois o histórico do mais recente.
 * O "visto" e o "Limpar" são os do sino (CanalSino, um registro por pessoa), então não há tabela nova.
 */
import { textoDoAviso, type PessoaSino } from "@/lib/canal/sino";

export type Origem = "amizade" | "escritorio" | "board" | "sala";
export type StatusNotificacao = "pendente" | "aceito" | "recusado";
export type Direcao = "recebido" | "enviado";

/** Um convite já lido do banco, no formato comum (a rota monta; aqui só regras). */
export type ConviteBruto = {
  origem: Origem;
  id: string;
  direcao: Direcao;
  status: string;
  pessoa: PessoaSino;
  criadoEm?: string | Date | null;
  /** quando foi aceito/recusado (sem = não se sabe: amizade não guarda) */
  respondidoEm?: string | Date | null;
  /** board, estudo ou conversa do convite */
  titulo?: string | null;
  /** board e sala: "editor" ou "leitor" */
  papel?: string | null;
  /** board/sala: o id para abrir; escritório: a conversa aberta no aceite */
  alvoId?: string | null;
};

export type Notificacao = {
  /** único entre as origens: "board:<id>" */
  chave: string;
  id: string;
  origem: Origem;
  direcao: Direcao;
  status: StatusNotificacao;
  pessoa: PessoaSino;
  texto: string;
  /** pede Aceitar / Recusar? */
  acao: boolean;
  /** quando aconteceu (ms): a resposta, ou o convite */
  em: number | null;
  /** quando foi respondido (ms) — o que conta como novidade para quem enviou */
  respondidoEm: number | null;
  alvoId: string | null;
  /** board e sala: o papel do convite (#917: o pop-up explica o que ele permite) */
  papel: Papel | null;
};

export type Papel = "leitor" | "editor";
const papelValido = (p: unknown): Papel | null => (p === "leitor" || p === "editor" ? p : null);

export const ROTULO_ORIGEM: Record<Origem, string> = { amizade: "Amizade", escritorio: "Escritório", board: "Board", sala: "Estudo" };

const ms = (v: string | Date | null | undefined): number | null => {
  if (v == null) return null;
  const n = +new Date(v);
  return Number.isFinite(n) ? n : null;
};

/** status de cada tabela → os três do sino (ConnectionRequest usa PENDING / ACCEPTED / REJECTED) */
export function normalizarStatus(s: unknown): StatusNotificacao {
  const v = typeof s === "string" ? s.toLowerCase() : "";
  if (v === "aceito" || v === "accepted") return "aceito";
  if (v === "recusado" || v === "rejected") return "recusado";
  return "pendente";
}

/** O papel com o nome que cada tela usa: o board diz "Pode ver / Pode editar"; a sala nova diz "Leitor / Editor". */
const permissao = (origem: Origem, papel?: string | null) => {
  if (origem === "sala") return papel === "editor" ? " · como editor" : papel === "leitor" ? " · como leitor" : "";
  return papel === "editor" ? " · pode editar" : papel === "leitor" ? " · pode ver" : "";
};

/** A frase de cada notificação, do ponto de vista de quem está olhando. */
export function textoDaNotificacao(n: { origem: Origem; direcao: Direcao; status: StatusNotificacao; nome: string; titulo?: string | null; papel?: string | null }): string {
  const nome = n.nome || "Alguém";
  const recebi = n.direcao === "recebido";
  if (n.origem === "escritorio") return textoDoAviso(n.direcao, n.status, nome, n.titulo);
  if (n.origem === "amizade") {
    if (recebi) return n.status === "pendente" ? `${nome} quer ser seu amigo` : n.status === "aceito" ? `Você e ${nome} agora são amigos` : `Você recusou o pedido de ${nome}`;
    return n.status === "pendente" ? `Pedido de amizade para ${nome}: pendente` : n.status === "aceito" ? `${nome} aceitou seu pedido de amizade` : `${nome} recusou seu pedido de amizade`;
  }
  const oque = n.origem === "board" ? "o board" : "o estudo";
  const no = n.origem === "board" ? "no board" : "no estudo";
  const t = `“${(n.titulo || "").trim() || "sem título"}”`;
  if (recebi) {
    if (n.status === "pendente") return `${nome} convidou você para ${oque} ${t}${permissao(n.origem, n.papel)}`;
    return n.status === "aceito" ? `Você entrou ${no} ${t}` : `Você recusou o convite para ${oque} ${t}`;
  }
  if (n.status === "pendente") return `Convite para ${nome} entrar ${no} ${t}: pendente`;
  return n.status === "aceito" ? `${nome} entrou ${no} ${t}` : `${nome} recusou o convite para ${oque} ${t}`;
}

/** Quantos itens já respondidos a lista mostra. */
export const MAX_HISTORICO = 20;

/**
 * Monta a lista: recebidos pendentes (mais novos primeiro) → histórico (respondidos, mais novos primeiro, até
 * MAX_HISTORICO, sem o que a pessoa limpou até `limpoAte`). Enviados pendentes não entram: não pedem nada de quem olha.
 */
export function montarNotificacoes(brutos: readonly ConviteBruto[], limpoAte: number | null = null): Notificacao[] {
  const vistos = new Set<string>();
  const todos: Notificacao[] = [];
  for (const b of brutos) {
    if (!b || typeof b.id !== "string" || !b.id) continue;
    const chave = `${b.origem}:${b.id}`;
    if (vistos.has(chave)) continue;
    vistos.add(chave);
    const status = normalizarStatus(b.status);
    const respondidoEm = status === "pendente" ? null : ms(b.respondidoEm);
    const pessoa = b.pessoa ?? { id: "", nome: "Alguém", avatar: null };
    todos.push({
      chave, id: b.id, origem: b.origem, direcao: b.direcao, status, pessoa,
      texto: textoDaNotificacao({ origem: b.origem, direcao: b.direcao, status, nome: pessoa.nome, titulo: b.titulo, papel: b.papel }),
      acao: b.direcao === "recebido" && status === "pendente",
      em: respondidoEm ?? ms(b.criadoEm),
      respondidoEm,
      alvoId: b.alvoId ?? null,
      papel: b.origem === "board" || b.origem === "sala" ? papelValido(b.papel) : null,
    });
  }
  const recente = (a: Notificacao, b: Notificacao) => (b.em ?? 0) - (a.em ?? 0);
  const pendentes = todos.filter((n) => n.acao).sort(recente);
  const historico = todos
    .filter((n) => n.status !== "pendente")
    .filter((n) => limpoAte == null || (n.em ?? 0) > limpoAte)
    .sort(recente)
    .slice(0, MAX_HISTORICO);
  return [...pendentes, ...historico];
}

/**
 * O número do selo: recebidos pendentes + respostas aos SEUS convites que chegaram depois de `vistoEm`. Sem
 * `vistoEm` (nunca abriu), as respostas não contam — igual ao sino do escritório.
 */
export function contadorDeNotificacoes(itens: readonly Notificacao[], vistoEm: number | null): number {
  const pendentes = itens.filter((n) => n.acao).length;
  if (vistoEm == null) return pendentes;
  return pendentes + itens.filter((n) => n.direcao === "enviado" && n.respondidoEm != null && n.respondidoEm > vistoEm).length;
}

/**
 * #917: o número no link LABORATÓRIO do menu de cima. Fora do Laboratório o pop-up não abre (cobria o título da
 * landing), então o número avisa; dentro dele o número já está no botão Perfil → 0.
 */
export const numeroNoLinkLab = (contador: number, pathname: string | null | undefined): number =>
  contador > 0 && !(pathname ?? "").startsWith("/research-lab") ? contador : 0;

/** O texto do selo: até 9, depois "9+". */
export const textoDoSelo = (n: number): string => (n > 9 ? "9+" : String(Math.max(0, Math.floor(n))));

/** O que ainda vai abrir o pop-up: recebidos pendentes que nunca abriram pop-up, o mais novo primeiro. */
export function paraPopup(itens: readonly Notificacao[], jaMostradas: ReadonlySet<string>): Notificacao[] {
  return itens.filter((n) => n.acao && !jaMostradas.has(n.chave));
}

/** Guarda só as chaves que ainda estão na lista (o localStorage não cresce para sempre). */
export function podarMostradas(mostradas: Iterable<string>, itens: readonly Notificacao[]): string[] {
  const vivas = new Set(itens.map((n) => n.chave));
  return [...new Set(mostradas)].filter((k) => vivas.has(k));
}

/** Tem o que limpar? (algum item já respondido) */
export const temHistorico = (itens: readonly Notificacao[]): boolean => itens.some((n) => n.status !== "pendente");

/**
 * Aceitar / Recusar chama a rota que CADA tipo já tem — nada de rota nova para responder.
 */
export function pedidoDeResposta(n: Pick<Notificacao, "origem" | "id">, aceitar: boolean): { url: string; method: "POST" | "PATCH"; body: Record<string, unknown> } {
  const id = encodeURIComponent(n.id);
  switch (n.origem) {
    case "amizade": return { url: "/api/network/respond", method: "PATCH", body: { requestId: n.id, status: aceitar ? "ACCEPTED" : "REJECTED" } };
    case "escritorio": return { url: `/api/canal/convites/${id}`, method: "POST", body: { acao: aceitar ? "aceitar" : "recusar" } };
    case "board": return { url: `/api/estudos/convites/${id}`, method: "POST", body: { aceitar } };
    case "sala": return { url: `/api/estudo/convites/${id}`, method: "POST", body: { aceitar } };
  }
}

/** Para onde o "Aceitar e abrir" leva (null = só aceita, sem abrir nada). */
export function destinoDoAceite(n: Pick<Notificacao, "origem" | "alvoId">): { tipo: "url"; url: string } | { tipo: "estudo"; estudoId: string } | null {
  if (n.origem === "board" && n.alvoId) return { tipo: "url", url: `/research-lab?tab=sala-de-estudos&board=${encodeURIComponent(n.alvoId)}` };
  if (n.origem === "escritorio") return { tipo: "url", url: "/research-lab?tab=escritorio" };
  if (n.origem === "sala" && n.alvoId) return { tipo: "estudo", estudoId: n.alvoId };
  return null;
}

/**
 * #917: uma linha que diz o que o papel permite, antes de aceitar. Os nomes são os de cada tela: a sala diz
 * "Leitor / Editor" (Compartilhar), o board diz "Pode ver / Pode editar" (ConvitesBoard). Sem papel → null.
 */
export function explicacaoDoPapel(n: Pick<Notificacao, "origem" | "papel">): string | null {
  if (n.origem === "sala") {
    if (n.papel === "leitor") return "Leitor: pode ler o estudo, não edita.";
    if (n.papel === "editor") return "Editor: mexe na árvore e conversa no estudo.";
  }
  if (n.origem === "board") {
    if (n.papel === "leitor") return "Pode ver: vê o board, não edita.";
    if (n.papel === "editor") return "Pode editar: cria e mexe nos cards do board.";
  }
  return null;
}

/** #917: o título do pop-up com vários pendentes ("3 convites novos"). */
export const tituloDaFila = (n: number): string => (n === 1 ? "1 convite novo" : `${n} convites novos`);

/** Rótulo do botão principal: "Aceitar e abrir" quando há o que abrir. */
export const rotuloAceitar = (n: Pick<Notificacao, "origem" | "alvoId">): string => (destinoDoAceite(n) ? "Aceitar e abrir" : "Aceitar");
