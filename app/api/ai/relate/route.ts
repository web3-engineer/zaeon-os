// Relação entre DOIS trabalhos (arrastar uma pesquisa sobre a outra).
// Dois níveis (ver lib/runtime/mode):
//   - mode "vercel"  → SIMPLES: relação a partir dos metadados (título+abstract). Sem PDF, sem 502.
//   - mode "gemini"  → SOFISTICADO: o Claude lê os DOIS PDFs inteiros (o nome do modo ficou do cliente antigo).
//   - texto interno  → docs gerados (sem PDF): relaciona pelo corpo dos dois.
// Tudo pelo envelope (lib/llm/envelope): Claude ou modelo local, nada de Google.
import { NextResponse } from "next/server";
import { getServerSession } from "next-auth";
import { authOptions } from "@/src/lib/auth";
import { prisma } from "@/src/lib/prisma";
import { gerar } from "@/lib/llm/envelope";
import { MODELO_PADRAO } from "@/lib/llm/modelos";
import { geminiText } from "@/lib/ai/gemini-text";
import { gerarTextoPublico } from "@/lib/llm/publico";
import { cacheJson, hashKey } from "@/src/lib/cache";
import { guard } from "@/src/lib/ratelimit";
import { extractDocText, buildRelateTextContext } from "@/lib/ai/docContext";

export const runtime = "nodejs";
export const maxDuration = 60;

interface DocRef { pdfUrl?: string; title?: string; abstract?: string; authors?: string[]; fileData?: string; text?: string; content?: string }

const SYSTEM = `Você é a Aura, parceira de pesquisa da Zaeon — conversa como uma colega esperta e gente boa,
não como um robô. Recebe dois trabalhos e explica, em português do Brasil e em TEXTO CORRIDO (sem listas
numeradas frias), como eles conversam entre si: o que cada um traz, onde se encontram, onde divergem ou se
completam, e como dá pra usá-los juntos numa pesquisa. Vá direto ao ponto, com calor e clareza. Use **negrito**
só no que realmente merece destaque — nada de encher de marcadores.`;

async function resolveMeta(userId: string, d: DocRef): Promise<DocRef> {
    if (d.abstract && d.title) return d;
    // limita p/ não carregar todas as sessões (causava 504): só as 40 mais recentes.
    const sessions = await prisma.scholarSession.findMany({
        where: { userId }, select: { references: true },
        orderBy: { createdAt: "desc" }, take: 40,
    });
    for (const s of sessions) {
        const refs = Array.isArray(s.references) ? (s.references as any[]) : [];
        const hit = refs.find((p) => (d.pdfUrl && p?.pdfUrl === d.pdfUrl) || (d.title && p?.title === d.title));
        if (hit) return { ...d, title: d.title || hit.title, abstract: d.abstract || hit.abstract, authors: d.authors || hit.authors };
    }
    return d;
}

export async function POST(req: Request) {
    const session = await getServerSession(authOptions);
    if (!session?.user?.email) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    const dbUser = await prisma.user.findUnique({ where: { email: session.user.email }, select: { id: true } });
    if (!dbUser) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

    const rl = await guard(req, "ai-relate", "ai-heavy");
    if (!rl.ok) return rl.response;

    const body = await req.json().catch(() => ({}));
    const mode: "vercel" | "gemini" = body.mode === "gemini" ? "gemini" : "vercel";
    const a: DocRef = body.a || {};
    const b: DocRef = body.b || {};

    // ───────── NÍVEL TEXTO (docs INTERNOS gerados): corpo dos dois → Gemini ─────────
    // Estudos/pesquisas do usuário já têm o texto no app/banco — não há PDF p/ baixar
    // (era a causa do 403). Se ambos trazem texto, relaciona direto, sem proxy de PDF.
    const aText = extractDocText({ text: a.text ?? a.content });
    const bText = extractDocText({ text: b.text ?? b.content });
    if (aText && bText) {
        try {
            const ctx = buildRelateTextContext({ title: a.title, text: aText }, { title: b.title, text: bText });
            const text = await geminiText({ system: SYSTEM, prompt: ctx, temperature: 0.5 });
            return NextResponse.json({ text, mode: "text" });
        } catch {
            return NextResponse.json({ error: "ai_error", text: "Falha ao relacionar os documentos." }, { status: 502 });
        }
    }

    // ───────── NÍVEL METADADOS: título+abstract → Gemini Flash ─────────
    // Vale para o modo "vercel" E para o modo "gemini" SEM os PDFs (fileData). O cliente
    // de arrastar-pra-cruzar manda só pdfUrl+title (sem baixar o PDF), então sem este
    // fallback o modo "gemini" devolvia 400 missing_pdf e o "cruzar" nunca funcionava.
    if (mode === "vercel" || !a.fileData || !b.fileData) {
        const [ma, mb] = await Promise.all([resolveMeta(dbUser.id, a), resolveMeta(dbUser.id, b)]);
        if (!ma.title && !ma.abstract && !mb.title && !mb.abstract) {
            return NextResponse.json({ error: "no_metadata", text: "Sem metadados pra relacionar. Use o nível Gemini (com os PDFs)." }, { status: 404 });
        }
        const ctx = `TRABALHO A:\nTítulo: ${ma.title || "(sem título)"}\n${ma.authors?.length ? `Autores: ${ma.authors.join(", ")}\n` : ""}Abstract: ${ma.abstract || "(sem abstract)"}\n\n` +
                    `TRABALHO B:\nTítulo: ${mb.title || "(sem título)"}\n${mb.authors?.length ? `Autores: ${mb.authors.join(", ")}\n` : ""}Abstract: ${mb.abstract || "(sem abstract)"}`;
        try {
            // mesma dupla de metadados → mesma relação (7d).
            const text = await cacheJson(hashKey("relate", { a: { t: ma.title, ab: ma.abstract }, b: { t: mb.title, ab: mb.abstract } }), 60 * 60 * 24 * 7,
              // só METADADOS públicos dos dois artigos → pool grátis (lib/llm/publico); texto do aluno e PDFs ficam no Vertex
              async () => (await gerarTextoPublico({ system: SYSTEM, prompt: ctx, temperature: 0.5, surface: "pesquisa", phase: "relacao-artigos", userId: dbUser.id })).texto);
            return NextResponse.json({ text, mode: "vercel" });
        } catch (e: any) {
            return NextResponse.json({ error: "ai_error", text: "Falha ao gerar a relação (leve)." }, { status: 502 });
        }
    }

    // ───────── NÍVEL SOFISTICADO: os 2 PDFs inteiros, lidos pelo Claude ─────────
    // (só chega aqui com fileData A e B presentes — caso contrário caiu no metadados acima)
    try {
        const res = await gerar({
            system: SYSTEM,
            messages: [
                { role: "user", text: "TRABALHO A (o PDF acima).", anexos: [{ tipo: "pdf", mime: "application/pdf", base64: a.fileData, nome: a.title }] },
                { role: "user", text: "TRABALHO B (o PDF acima).", anexos: [{ tipo: "pdf", mime: "application/pdf", base64: b.fileData, nome: b.title }] },
            ],
            user: "Analise a RELAÇÃO entre os dois trabalhos conforme as instruções do sistema.",
            model: MODELO_PADRAO, pensar: "medium", maxOutputTokens: 8_000, timeoutMs: 55_000,
            ctx: { agentKey: "aura", surface: "pesquisa", userId: dbUser.id, phase: "relacao-pdfs" },
        });
        return NextResponse.json({ text: res.texto, mode: "gemini" });   // "gemini" é o NOME do nível no cliente (o com PDFs), não o modelo
    } catch (e: any) {
        console.error("relate (PDFs) error:", e?.message);
        return NextResponse.json({ error: "ai_error", text: "Falha ao ler os dois PDFs. Tente de novo em instantes." }, { status: 502 });
    }
}
