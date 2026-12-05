/**
 * components/coletivo/api — o que a tela da sala pede ao servidor. A prévia (/zz-coletivo) injeta uma versão falsa.
 */
import type { Bloco } from "@/lib/coletivo/quadro";
import type { TesteSalaDTO } from "@/lib/coletivo/server";

export type BlocoTurma = { id: string; tipo: string; conteudo: string; largura: number; autor: string; meu: boolean };
export type Resposta = { teste?: TesteSalaDTO; nota?: number; comentario?: string; fim?: { aprovado: boolean; soma: number }; erro?: string };
export type ApiColetivo = {
  quadro(nodeId: string): Promise<{ blocos: Bloco[]; daTurma: BlocoTurma[]; gerado: boolean } | null>;
  acrescentar(nodeId: string, tipo: "nota" | "da-conversa", conteudo: string, largura: number): Promise<boolean>;
  comecarTeste(nodeId: string): Promise<{ teste?: TesteSalaDTO; erro?: string }>;
  responder(testeId: string, resposta: string): Promise<Resposta>;
  convite(): Promise<string | null>;
};

const H = { "Content-Type": "application/json" };
async function pedir<T>(url: string, init?: RequestInit): Promise<{ ok: boolean; dados: T | null }> {
  const r = await fetch(url, { cache: "no-store", ...init }).catch(() => null);
  const dados = r ? ((await r.json().catch(() => null)) as T | null) : null;
  return { ok: !!r?.ok, dados };
}
const erroDe = (d: unknown) => (d && typeof (d as { error?: unknown }).error === "string" ? (d as { error: string }).error : "Não deu certo agora. Tente de novo.");

export function apiReal(salaId: string): ApiColetivo {
  const base = `/api/coletivo/${salaId}`;
  return {
    async quadro(nodeId) {
      const { ok, dados } = await pedir<{ blocos: Bloco[]; daTurma: BlocoTurma[]; gerado: boolean }>(`${base}/quadro?nodeId=${encodeURIComponent(nodeId)}`);
      return ok ? dados : null;
    },
    async acrescentar(nodeId, tipo, conteudo, largura) {
      return (await pedir(`${base}/quadro`, { method: "POST", headers: H, body: JSON.stringify({ nodeId, tipo, conteudo, largura }) })).ok;
    },
    async comecarTeste(nodeId) {
      const { ok, dados } = await pedir<{ teste: TesteSalaDTO }>(`${base}/teste`, { method: "POST", headers: H, body: JSON.stringify({ nodeId }) });
      return ok && dados ? { teste: dados.teste } : { erro: erroDe(dados) };
    },
    async responder(testeId, resposta) {
      const { ok, dados } = await pedir<Resposta>(`${base}/teste/${testeId}`, { method: "POST", headers: H, body: JSON.stringify({ resposta }) });
      return ok && dados ? dados : { erro: erroDe(dados) };
    },
    async convite() {
      const { ok, dados } = await pedir<{ url: string }>(`${base}/convite`, { method: "POST" });
      return ok && dados?.url ? new URL(dados.url, window.location.origin).toString() : null;
    },
  };
}
