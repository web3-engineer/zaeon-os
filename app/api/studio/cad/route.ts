/**
 * /api/studio/cad — a PEÇA do Eiffel: tema da conversa → roteiro de comandos → sólido de verdade.
 *
 * Esta rota NÃO EXISTIA, e era a causa concreta do "o Eiffel não gera artefato" (medido em produção
 * em 2026-11-10): o `studioClient` caía no caminho genérico, postava em `/api/studio/cad`, e o
 * caminho casava com a rota DINÂMICA `app/api/studio/[id]`, que só exporta GET e DELETE. O Next
 * devolvia 405 COM CORPO VAZIO, então `data?.error` era `undefined` — e a bolha ficava muda em vez
 * de explicar. Com o arquivo aqui, o POST tem dono.
 *
 * ────────────────────────── o modelo escreve, o kernel decide ──────────────────────────
 * O LLM escreve o ROTEIRO; quem diz que a peça existe é o `solidcraft-cli`. Roteiro que não
 * constrói não vira artefato — vira 422 com a mensagem do kernel. É a mesma fronteira do
 * `/api/studio/molecule` (PubChem) e do `/api/studio/anatomia` (BodyParts3D): num produto de
 * educação, geometria inventada é ficção com cara de engenharia.
 *
 * ────────────────────────── confinamento ──────────────────────────
 * Cada pedido trabalha numa pasta própria sob `RAIZ_CAD` (`lib/cad/mcp`), que é o mesmo
 * `--allow-path` do conector MCP. A pasta leva o id do dono e um sufixo aleatório: dois pedidos
 * simultâneos não se pisam, e nada é escrito fora dali.
 *
 * ⚠️ O BINÁRIO SÓ EXISTE NA IMAGEM (estágio Rust do Dockerfile). Em desenvolvimento e no CI ele não
 * está, e por isso a rota responde 503 em vez de estourar — o mesmo trilho que o atlas de anatomia
 * usa para "o servidor está sem o dado".
 */
import { NextResponse } from "next/server";
import { prisma } from "@/src/lib/prisma";
import { guard } from "@/src/lib/ratelimit";
import { studioUid } from "@/lib/studio/auth";
import { loadStudyContext } from "@/lib/studio/content";
import { artefatoDaPeca, cadDisponivel, gerarPeca } from "@/lib/cad/gerar";

export const runtime = "nodejs";
// Mais folgado que o molecule (60 s): aqui há uma chamada de modelo MAIS três execuções do kernel.
// A conta tem de fechar: 60 s de modelo + 4 execuções de kernel a 25 s = 160 s, e ainda sobra
// folga para o banco dentro dos 240. Com os 45 s por execução que eu tinha posto, o pior caso
// estourava os 180 e o pedido morria depois de ter feito todo o trabalho.
export const maxDuration = 240;

/**
 * O teto do tema. Peça se descreve em uma linha; um tópico de dez mil caracteres só gastaria cota
 * de modelo — a cota é compartilhada, e o balde de requisições conta PEDIDOS, não tokens.
 */
const MAX_TEMA = 300;

export async function POST(req: Request) {
  const userId = await studioUid();
  if (!userId) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

  // `ai-heavy`: queima cota de modelo E roda três processos de CAD. Não é um balde leve.
  const rl = await guard(req, "studio-cad", "ai-heavy");
  if (!rl.ok) return rl.response;

  const body = await req.json().catch(() => ({}) as any);
  const spaceId: string | undefined = typeof body.spaceId === "string" ? body.spaceId : undefined;
  let tema: string = typeof body.topic === "string" ? body.topic.trim() : "";

  // Sem tópico explícito, o TÍTULO do estudo em foco — nunca o conteúdo. Peça se descreve por nome;
  // texto corrido só daria ao modelo um parágrafo pra interpretar como se fosse especificação.
  if (!tema && spaceId) {
    const ctx = await loadStudyContext({ ownerId: userId, spaceId });
    tema = (ctx.title || "").trim();
  }
  if (!tema) return NextResponse.json({ error: "Diga qual peça você quer." }, { status: 400 });
  if (tema.length > MAX_TEMA) {
    return NextResponse.json({ error: `Descreva a peça em até ${MAX_TEMA} caracteres.` }, { status: 400 });
  }

  // 503 e não 404, de propósito: é o SERVIDOR que está sem o kernel, não a peça que não existe.
  // Confundir os dois faria o aluno achar que o pedido dele é que estava errado.
  if (!cadDisponivel()) {
    return NextResponse.json({ error: "O kernel CAD não está disponível neste servidor." }, { status: 503 });
  }

  const r = await gerarPeca(tema, userId);
  if (!r.ok) {
    return r.code === "modelo" ? NextResponse.json({ error: r.motivo }, { status: 502 })
      : NextResponse.json({ error: r.motivo, code: r.code }, { status: 422 });
  }
  const art = await prisma.studioArtifact.create({ data: artefatoDaPeca(tema, userId, r.meta) });
  return NextResponse.json(art);
}
