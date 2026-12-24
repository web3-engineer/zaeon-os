/**
 * lib/cad/gerar — a descrição de uma peça → a peça construída: o modelo escreve o roteiro, o kernel SolidCraft constrói.
 * É o que a rota /api/studio/cad e o gerador das lições (lib/estudo/gerador/visual) usam. O binário só existe na imagem de
 * produção: `cadDisponivel` diz se dá.
 */
import { execFile } from "node:child_process";
import { existsSync } from "node:fs";
import { mkdir, readFile, rm, writeFile } from "node:fs/promises";
import { randomUUID } from "node:crypto";
import { skinDaVitrine } from "@/lib/estudos/skinVitrine";
import { gerarJson } from "@/lib/llm/envelope";
import { CAMINHO_BIN_SOLIDCRAFT, RAIZ_CAD } from "@/lib/cad/mcp";
import { construirPeca, lerScript, type Correr, type Disco } from "@/lib/cad/construir";
import { SYSTEM_ROTEIRO, tituloDaPeca, userRoteiro } from "@/lib/cad/roteiro";

/** O teto de parede de cada execução do binário. Peça de aula não leva minutos; travar, leva. */
const PRAZO_CLI_MS = 25_000;

export const cadDisponivel = (): boolean => existsSync(CAMINHO_BIN_SOLIDCRAFT);

const correrDeVerdade: Correr = (args) =>
  new Promise((resolve) => {
    execFile(CAMINHO_BIN_SOLIDCRAFT, [...args], { timeout: PRAZO_CLI_MS, maxBuffer: 32 * 1024 * 1024 },
      (erro, stdout, stderr) => {
        const saida = `${stdout || ""}${stderr || ""}`.trim();
        resolve({ ok: !erro, saida: saida || (erro ? String(erro.message) : "") });
      });
  });

const discoDeVerdade: Disco = {
  escrever: (c, t) => writeFile(c, t, "utf8"),
  lerTexto: (c) => readFile(c, "utf8"),
  lerBase64: async (c) => (await readFile(c)).toString("base64"),
};

export type PecaGerada = { ok: true; meta: Record<string, unknown> } | { ok: false; code: string; motivo: string };

export async function gerarPeca(tema: string, userId: string): Promise<PecaGerada> {
  let bruto: unknown;
  try {
    bruto = await gerarJson<unknown>({
      system: SYSTEM_ROTEIRO,
      user: userRoteiro(tema),
      json: true,
      temperature: 0.2,          // roteiro é especificação, não redação: variedade aqui só erra mais
      timeoutMs: 60_000,
      // O consumo entra no TokenLedger na conta do EIFFEL, não da Aura: é a peça dele que custa.
      ctx: { agentKey: "eiffel", surface: "estudos", userId },
    });
  } catch { return { ok: false, code: "modelo", motivo: "Não consegui escrever o roteiro da peça agora." }; }

  const lido = lerScript(bruto);
  if (!lido.ok) return { ok: false, code: "roteiro_invalido", motivo: lido.motivo };

  // UUID INTEIRO: com 8 caracteres dois pedidos do mesmo dono podiam colidir, e aí um apagaria os
  // arquivos do outro na limpeza. O nome é descartável, não precisa ser curto.
  const pasta = `${RAIZ_CAD}/${userId.slice(0, 12)}-${randomUUID()}`;
  try {
    await mkdir(pasta, { recursive: true });
    const r = await construirPeca(lido.script, { correr: correrDeVerdade, disco: discoDeVerdade, pasta });
    if (!r.ok) return { ok: false, code: r.code, motivo: r.motivo };
    return { ok: true, meta: {
      titulo: tituloDaPeca(tema),
      // O ROTEIRO é o artefato canônico — pequeno, diffável, reconstrói a peça inteira.
      script: lido.script,
      png: r.peca.png,
      ...(r.peca.step ? { step: r.peca.step } : {}),
      ...(r.peca.gltf ? { gltf: r.peca.gltf } : {}),
      ...(r.peca.volumeMm3 !== undefined ? { volumeMm3: r.peca.volumeMm3 } : {}),
      fonte: "SolidCraft (tangency-labs, MIT/Apache-2.0)",
    } };
  } finally {
    // A pasta é descartável por desenho: o roteiro guardado no artefato reconstrói tudo.
    await rm(pasta, { recursive: true, force: true }).catch(() => {});
  }
}

/** a linha do StudioArtifact de uma peça pronta */
export const artefatoDaPeca = (tema: string, ownerId: string, meta: Record<string, unknown>) => ({
  ownerId, sourceIds: [] as string[], kind: "cad", skin: skinDaVitrine({ kind: "cad" }), status: "done", mime: "model/step", title: tituloDaPeca(tema), meta: meta as any,
});
