/**
 * lib/agent/avisosDeFora-boot.ts — LIGA OS AVISOS PARA FORA (lib/agent/avisosDeFora) ao servidor.
 *
 * Até 01/01/2027 o módulo de avisos existia, testado, e NINGUÉM o chamava. Aqui ele ganha o destino (lido do
 * ambiente do servidor, que é de quem opera) e os pontos de emissão: o fim de cada turno do chat (runChatTurn), a
 * gravação de lembranças (lib/agent/memory), o fim da geração de um estudo (lib/estudo/gerador/licao) e o fim de uma
 * tarefa agendada (lib/chore/run). Use `avisar` nesses pontos: ele não espera a entrega nem lança.
 *   AVISOS_DE_FORA_URL      endereço público http(s) que recebe o POST assinado
 *   AVISOS_DE_FORA_SEGREDO  segredo da assinatura (16 letras ou mais); nunca sai em log nem em resumo
 *   AVISOS_DE_FORA_TIPOS    opcional: tipos separados por vírgula (vazio = todos)
 * Sem as duas primeiras, nada é enviado e o chat segue igual.
 *
 * O QUE VAI NO AVISO: só forma e código fixo (agente, superfície, duração, quantas ferramentas, se houve resposta).
 * Nunca o texto da conversa, o nome, o e-mail nem o identificador da pessoa. `dadosSeguros` garante isso: só passa
 * número, booleano e texto curto sem espaço (código), das chaves permitidas.
 */
import { TIPOS, entregar, montarAviso, type Destino, type Entrega, type TipoDeAviso } from "./avisosDeFora";

const CHAVES = ["agente", "superficie", "ms", "ferramentas", "comResposta", "modo", "codigo", "quantas", "total", "falhas", "status"] as const;
export function dadosSeguros(dados: Record<string, unknown>): Record<string, string | number | boolean> {
  const saida: Record<string, string | number | boolean> = {};
  for (const k of CHAVES) {
    const v = dados[k];
    if (typeof v === "boolean" || (typeof v === "number" && Number.isFinite(v))) saida[k] = v;
    else if (typeof v === "string" && /^[\w:.-]{1,40}$/.test(v)) saida[k] = v;
  }
  return saida;
}

export function destinoDoAmbiente(env: Record<string, string | undefined> = process.env): Destino | null {
  const url = env.AVISOS_DE_FORA_URL?.trim(), segredo = env.AVISOS_DE_FORA_SEGREDO?.trim();
  if (!url || !segredo) return null;
  const tipos = (env.AVISOS_DE_FORA_TIPOS ?? "").split(",").map((t) => t.trim()).filter((t): t is TipoDeAviso => (TIPOS as readonly string[]).includes(t));
  return { url, segredo, tipos };
}

type Estado = { enviados: number; falhas: number; ultimo: { tipo: TipoDeAviso; ok: boolean; status: number | null; motivo?: string; em: string } | null };
const g = globalThis as unknown as { __zaeonAvisosDeFora?: Estado };
const estado = (): Estado => (g.__zaeonAvisosDeFora ??= { enviados: 0, falhas: 0, ultimo: null });

/** Manda o aviso se houver destino. Nunca lança; quem chama usa `void` e segue. */
export async function avisarDeFora(tipo: TipoDeAviso, dados: Record<string, unknown>, deps: { env?: Record<string, string | undefined>; entregar?: typeof entregar } = {}): Promise<Entrega | null> {
  const destino = destinoDoAmbiente(deps.env);
  if (!destino) return null;
  try {
    const r = await (deps.entregar ?? entregar)(destino, montarAviso(tipo, dadosSeguros(dados)));
    if (r.motivo === "nao_quer") return r;
    const e = estado(); if (r.ok) e.enviados++; else e.falhas++;
    e.ultimo = { tipo, ok: r.ok, status: r.status, motivo: r.motivo, em: new Date().toISOString() };
    return r;
  } catch { estado().falhas++; return null; }
}

/** Para os pontos de emissão: dispara e segue. Sem destino no ambiente, não faz nada. */
export function avisar(tipo: TipoDeAviso, dados: Record<string, unknown>): void { void avisarDeFora(tipo, dados).catch(() => null); }

/** o que o painel do admin mostra: ligado ou não, para onde (só o servidor de destino, sem caminho) e a contagem */
export function resumoDosAvisos(env: Record<string, string | undefined> = process.env): { ligado: boolean; destino: string | null; tipos: string[]; enviados: number; falhas: number; ultimo: Estado["ultimo"] } {
  const d = destinoDoAmbiente(env), e = estado();
  let host: string | null = null;
  try { host = d ? new URL(d.url).host : null; } catch { host = null; }
  return { ligado: !!d, destino: host, tipos: d?.tipos?.length ? [...d.tipos] : d ? [...TIPOS] : [], enviados: e.enviados, falhas: e.falhas, ultimo: e.ultimo };
}
/** SÓ PARA TESTES */
export function _zerarAvisos(): void { g.__zaeonAvisosDeFora = { enviados: 0, falhas: 0, ultimo: null }; }
