/**
 * lib/reuniao/run.ts — `runReuniao`: porte fiel do `run_meeting` (virtual-lab, MIT). PURO: modelo por `deps`.
 *
 * L4 (não se otimiza): ordem de fala fixa, rodadas finitas, "pass" permitido, o PI sintetiza e a rodada
 * final é só do PI. Aditivos da Zaeon: ledger por rodada (estagnação), cancelamento, orçamento e eventos.
 */
import type { DepsReuniao, EncerradaPor, Fala, Membro, Mensagem, PapelFala, ReuniaoArgs, ReuniaoResult, SecaoAta, ProgressLedger } from "./tipos";
import { MEMBROS_MAX, RODADAS_MAX, SECOES_ATA } from "./tipos";
import { CRITICO } from "./critico";
import { estagnou } from "./ledger";
import * as P from "./prompts";

/** Uma entrada do histórico linear compartilhado: prompt do condutor ou fala de alguém. */
export type Entrada = { de: "condutor"; texto: string } | { de: string; nome: string; texto: string };

/** O histórico visto por `quem`: as falas dele viram "model"; o resto, "user" com o nome na frente. Vizinhos de mesmo papel se fundem. */
export function mensagensPara(quem: string, historico: Entrada[]): Mensagem[] {
  const out: Mensagem[] = [];
  for (const e of historico) {
    const role: Mensagem["role"] = e.de === quem ? "model" : "user";
    const text = e.de === "condutor" || e.de === quem ? e.texto : `[${(e as { nome: string }).nome}]: ${e.texto}`;
    const ult = out[out.length - 1];
    if (ult && ult.role === role) ult.text += "\n\n" + text;
    else out.push({ role, text });
  }
  return out;
}

export const ehPass = (texto: string) => /^["'“”\s]*pass(o)?["'“”\s.!]*$/i.test(texto.trim());

/** PURO: parse dos "### …". Seção ausente = "". Tolera espaço e caixa diferentes no cabeçalho. */
export function extrairSecoes(resumo: string): Record<SecaoAta, string> {
  const out = Object.fromEntries(SECOES_ATA.map((s) => [s, ""])) as Record<SecaoAta, string>;
  const chave = (s: string) => s.toLowerCase().replace(/[^a-z]/g, "");
  const mapa = new Map(SECOES_ATA.map((s) => [chave(s), s]));
  let atual: SecaoAta | null = null;
  for (const linha of String(resumo ?? "").split("\n")) {
    const m = /^\s*#{2,4}\s*(.+?)\s*#*\s*$/.exec(linha);
    if (m) { atual = mapa.get(chave(m[1])) ?? null; continue; }
    if (atual) out[atual] += linha + "\n";
  }
  for (const s of SECOES_ATA) out[s] = out[s].trim();
  return out;
}

export function validarTime(a: Pick<ReuniaoArgs, "tipo" | "pi" | "membros">): void {
  if (a.tipo === "critico") {
    if (a.membros.length !== 1) throw new Error("reuniao: tipo 'critico' pede exatamente 1 agente em `membros`");
    return;
  }
  if (a.membros.length < 1) throw new Error("reuniao: precisa de ao menos 1 membro");
  if (a.membros.length > MEMBROS_MAX) throw new Error(`reuniao: no máximo ${MEMBROS_MAX} membros`);
  const chaves = a.membros.map((m) => m.agentKey);
  if (chaves.includes(a.pi.agentKey)) throw new Error("reuniao: o PI não pode estar entre os membros");
  if (new Set(chaves).size !== chaves.length) throw new Error("reuniao: membros repetidos");
}

export async function runReuniao(a: ReuniaoArgs, d: DepsReuniao): Promise<ReuniaoResult> {
  validarTime(a);
  const R = Math.max(1, Math.min(RODADAS_MAX, Math.floor(a.rodadas) || 1));
  const historico: Entrada[] = [];
  const falas: Fala[] = [];
  const ledgers: ProgressLedger[] = [];
  let chamadas = 0;
  let encerradaPor: EncerradaPor = "fim";
  let rodadasExecutadas = 0;

  /** Cabe mais uma chamada? As não finais guardam 1 de reserva para a final do PI. */
  const cabe = (final: boolean) => !d.orcamento || d.orcamento.restante() >= (final ? 1 : 2);
  const gastar = () => { chamadas++; d.orcamento?.gastar(1); };

  async function fala(quem: Membro | "critico", papel: PapelFala, rodada: number, prompt: string): Promise<void> {
    const key = quem === "critico" ? CRITICO.agentKey : quem.agentKey;
    const nome = quem === "critico" ? CRITICO.nome : quem.nome;
    historico.push({ de: "condutor", texto: prompt });
    d.emitir?.({ tipo: "estado", agentKey: key, estado: "redigindo" });
    let texto: string;
    try {
      gastar();
      texto = String((await d.falar(quem, mensagensPara(key, historico), { papel, rodada })) ?? "").trim();
    } finally {
      d.emitir?.({ tipo: "estado", agentKey: key, estado: "ocioso" });
    }
    const pass = papel === "membro" && ehPass(texto);
    const f: Fala = { quem: key, papel, rodada, texto, ...(pass ? { pass: true } : {}) };
    falas.push(f);
    historico.push({ de: key, nome, texto });
    if (!pass) d.emitir?.({ tipo: "fala", fala: f });
  }

  /** Motivo para parar ANTES da próxima fala não final (null = segue). */
  const parar = (): EncerradaPor | null => (d.cancelado?.() ? "cancelada" : !cabe(false) ? "teto" : null);

  if (a.tipo === "comite") {
    const nomes = a.membros.map((m) => `${m.nome} (${m.papel})`);
    historico.push({ de: "condutor", texto: P.abertura(a.pi.nome, nomes, a.pauta, R) });
    corpo: for (let r = 0; r < R; r++) {
      const time = [a.pi, ...a.membros];
      for (let i = 0; i < time.length; i++) {
        const motivo = parar();
        if (motivo) { encerradaPor = motivo; break corpo; }
        if (i === 0) await fala(a.pi, "pi", r, r === 0 ? P.piInicial(a.pi.nome) : P.piIntermediario(a.pi.nome, r, R));
        else await fala(time[i], "membro", r, P.membro(time[i].nome, r + 1, R));
      }
      rodadasExecutadas = r + 1;
      if (d.ledger && cabe(false) && !d.cancelado?.()) {
        gastar();
        const l = await d.ledger(falas, r);
        ledgers.push(l);
        d.emitir?.({ tipo: "ledger", rodada: r, ledger: l });
        if (estagnou(ledgers) && r < R - 1) { encerradaPor = "estagnacao"; break corpo; }
      }
    }
    // Rodada final: só o PI, com o que houver.
    if (cabe(true)) await fala(a.pi, "pi", R, P.piFinal(a.pi.nome, a.pauta));
    else if (encerradaPor === "fim") encerradaPor = "teto";
  } else {
    const ag = a.membros[0];
    await fala(ag, "membro", 0, P.individualInicio(ag.nome, a.pauta));
    for (let r = 0; r < R; r++) {
      const motivo = d.cancelado?.() ? "cancelada" : !d.orcamento || d.orcamento.restante() >= 2 ? null : "teto";
      if (motivo) { encerradaPor = motivo; break; }
      await fala("critico", "critico", r, P.critico(CRITICO.nome, ag.nome));
      await fala(ag, "membro", r + 1, P.agenteAposCritica(CRITICO.nome, ag.nome));
      rodadasExecutadas = r + 1;
    }
  }

  // Resumo = a última fala do condutor da reunião (get_summary); sem final, o que já houve.
  const dono = a.tipo === "comite" ? a.pi.agentKey : a.membros[0].agentKey;
  const ultima = [...falas].reverse().find((f) => f.quem === dono && !f.pass);
  const resumo = ultima?.texto ?? "";
  d.emitir?.({ tipo: "fim", encerradaPor });
  return { falas, resumo, secoes: extrairSecoes(resumo), rodadasExecutadas, encerradaPor, chamadas };
}
