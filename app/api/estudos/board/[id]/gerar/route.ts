/**
 * POST /api/estudos/board/:id/gerar { cardId, acao: "percurso" | "resposta" } → { board, criados }
 * O HARNESS dentro do card (lib/estudos/harness): "percurso" chama o percursor (o Cérebro) e ramifica os passos;
 * "resposta" chama a RESPOSTA CERTEIRA (a literatura, com cada citação conferida no texto do artigo) e ramifica as
 * CONFIRMAÇÕES (com as fontes) e as ESPECULAÇÕES. Só dono/editor; os cards entram pra todo mundo no board.
 *
 * #919 (itens 9 e 14): a Resposta certeira leva de 20 a 40 s. Com `Accept: application/x-ndjson`, a rota responde
 * EM PARTES: uma linha por etapa de verdade ({tipo:"etapa", etapa, artigos?}) e, no fim, {tipo:"fim", board, criados}
 * ou {tipo:"erro", error, etapa}. Sem esse Accept (e no percurso), a resposta é a de antes, num JSON só.
 */
export const runtime = "nodejs";
export const dynamic = "force-dynamic";
export const maxDuration = 180;
import { NextResponse } from "next/server";
import { podeEscrever } from "@/lib/cartolina/access";
import { boardDoUsuario, patchBoardEstudos } from "@/lib/estudos/board-server";
import { cardsDaResposta, cardsDoPercurso, temaDoCard } from "@/lib/estudos/harness";
import { ErroEtapa, etapa as emEtapa, gerarPassos, mensagemDeFalha, respostaCerteira } from "@/lib/estudos/harness-server";
import { entrarNoBoard, falhaBoard } from "@/lib/estudos/rota";
import { NDJSON, type LinhaGerar, type Progresso } from "@/lib/estudos/progresso";
import { MAX_RESPOSTA_IA, forumOn } from "@/lib/estudos/forum";
import { contextoDoCard } from "@/lib/estudos/forum-server";
import { filhosDe, novoIdCard, posicaoDoFilho, proximoNum, type CardEstudo } from "@/lib/estudos/board";
import { responderNoTema } from "@/lib/estudos/harness-server";

/** FÓRUM (FORUM_ESTUDOS): "Perguntar à IA" — a IA responde no contexto do card e a resposta vira UM subcard de pergunta */
async function perguntarNoTema(boardId: string, userId: string, cardId: unknown, pergunta: unknown): Promise<Response> {
  const p = typeof pergunta === "string" ? pergunta.trim() : "";
  if (typeof cardId !== "string" || p.length < 2) return falhaBoard("invalid");
  const board = await boardDoUsuario(boardId, userId);
  if (!board) return falhaBoard("not_found");
  if (!podeEscrever(board.papel)) return falhaBoard("forbidden");
  const pai = board.cards.find((c) => c.id === cardId);
  if (!pai) return falhaBoard("invalid");
  let resposta: string;
  try { resposta = (await responderNoTema(contextoDoCard(board.cards, pai.id), p)).trim().slice(0, MAX_RESPOSTA_IA); }
  catch (e) { console.error("[forum] perguntar à IA falhou:", e instanceof Error ? e.message : e); resposta = ""; }
  if (!resposta) return NextResponse.json({ error: "A IA não respondeu agora — tente de novo." }, { status: 502 });
  const card: CardEstudo = {
    id: novoIdCard("pergunta"), tipo: "pergunta", ...posicaoDoFilho(pai, filhosDe(board.cards, pai.id), "pergunta", () => 150),
    pai: pai.id, autor: userId, em: Date.now(), num: proximoNum(board.cards, "pergunta"), titulo: p.slice(0, 200), corpo: resposta,
  };
  const r = await patchBoardEstudos(boardId, userId, { upsert: [card] });
  return r.ok ? NextResponse.json({ board: r.board, criados: 1 }) : falhaBoard(r.motivo);
}

export async function POST(req: Request, { params }: { params: { id: string } }) {
  const a = await entrarNoBoard(req, "estudos-board-gerar", "ai-heavy"); if ("response" in a) return a.response;
  const b = await req.json().catch(() => ({})) as { cardId?: unknown; acao?: unknown; pergunta?: unknown };
  if (b.acao === "conversa" && forumOn()) return perguntarNoTema(params.id, a.userId, b.cardId, b.pergunta);
  if (typeof b.cardId !== "string" || (b.acao !== "percurso" && b.acao !== "resposta")) return falhaBoard("invalid");
  const board = await boardDoUsuario(params.id, a.userId);
  if (!board) return falhaBoard("not_found");
  if (!podeEscrever(board.papel)) return falhaBoard("forbidden");
  const card = board.cards.find((c) => c.id === b.cardId);
  if (!card || (b.acao === "percurso" && card.tipo !== "estudo")) return falhaBoard("invalid");
  const tema = temaDoCard(card);
  if (tema.length < 3) return NextResponse.json({ error: "Escreva o tema no card antes." }, { status: 400 });
  if (b.acao === "resposta" && (req.headers.get("accept") ?? "").includes(NDJSON)) {
    const userId = a.userId, cardsAntes = board.cards;
    const enc = new TextEncoder();
    const corpo = new ReadableStream<Uint8Array>({
      async start(ctrl) {
        let aberto = true;
        const mandar = (l: LinhaGerar) => { if (!aberto) return; try { ctrl.enqueue(enc.encode(`${JSON.stringify(l)}\n`)); } catch { aberto = false; } };
        try {
          const resp = await respostaCerteira(tema, (p: Progresso) => mandar({ tipo: "etapa", ...p }));
          const novos = await emEtapa("montar", () => cardsDaResposta(card, cardsAntes, resp, userId));
          if (!novos.length) mandar({ tipo: "fim", board, criados: 0 });
          else {
            const r = await emEtapa("salvar", () => patchBoardEstudos(params.id, userId, { upsert: novos }));
            if (r.ok) mandar({ tipo: "fim", board: r.board, criados: novos.length });
            else mandar({ tipo: "erro", error: mensagemDeFalha("resposta", "salvar"), etapa: "salvar" });
          }
        } catch (e) {
          const etapa = e instanceof ErroEtapa ? e.etapa : null;
          console.error(`[estudos] harness falhou (resposta, em partes${etapa ? `, etapa ${etapa}` : ""}):`, e instanceof Error ? e.message : e);
          mandar({ tipo: "erro", error: mensagemDeFalha("resposta", etapa), etapa });
        } finally {
          if (aberto) { aberto = false; try { ctrl.close(); } catch { /* quem pediu já foi embora */ } }
        }
      },
    });
    // sem guardar em cache nem segurar no proxy (nginx): cada linha tem de chegar na hora
    return new Response(corpo, { headers: { "Content-Type": `${NDJSON}; charset=utf-8`, "Cache-Control": "no-cache, no-transform", "X-Accel-Buffering": "no" } });
  }
  try {
    // #909: "montar" e "salvar" também têm nome — um erro depois da IA não volta mais sem a etapa
    const novos = b.acao === "percurso"
      ? cardsDoPercurso(card, board.cards, await gerarPassos(tema), a.userId)
      : await (async () => { const resp = await respostaCerteira(tema); return emEtapa("montar", () => cardsDaResposta(card, board.cards, resp, a.userId)); })();
    if (!novos.length) return NextResponse.json({ board, criados: 0 });
    const r = await emEtapa("salvar", () => patchBoardEstudos(params.id, a.userId, { upsert: novos }));
    return r.ok ? NextResponse.json({ board: r.board, criados: novos.length }) : falhaBoard(r.motivo);
  } catch (e) {
    const etapa = e instanceof ErroEtapa ? e.etapa : null;
    console.error(`[estudos] harness falhou (${b.acao}${etapa ? `, etapa ${etapa}` : ""}):`, e instanceof Error ? e.message : e);
    return NextResponse.json({ error: mensagemDeFalha(b.acao, etapa), etapa }, { status: 502 });
  }
}

