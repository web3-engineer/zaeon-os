import { PrismaClient } from "@prisma/client";

const prisma = new PrismaClient();

// A IA sai SÓ pelo gateway da casa (LiteLLM: modelos locais + Claude). Sem SDK de provedor.
// GATEWAY_URL (ex.: http://litellm:4000) + GATEWAY_KEY_DEFAULT (ou GATEWAY_MASTER_KEY) no .env.
const MODELO = process.env.BACKEND_MODELO || "claude-haiku";

export async function pedirAoGateway(prompt: string): Promise<string> {
    const base = (process.env.GATEWAY_URL || "").replace(/\/+$/, "").replace(/\/v1$/, "");
    const chave = process.env.GATEWAY_KEY_DEFAULT || process.env.GATEWAY_MASTER_KEY || "";
    if (!base || !chave) throw new Error("GATEWAY_URL e a chave do gateway não estão configurados.");
    const r = await fetch(`${base}/v1/chat/completions`, {
        method: "POST",
        headers: { "Content-Type": "application/json", Authorization: `Bearer ${chave}` },
        body: JSON.stringify({ model: MODELO, max_tokens: 1024, messages: [{ role: "user", content: prompt }] }),
        signal: AbortSignal.timeout(60_000),
    });
    if (!r.ok) throw new Error(`gateway respondeu ${r.status}`);
    const dados: any = await r.json();
    return String(dados?.choices?.[0]?.message?.content ?? "");
}

export const chatWithZaeon = async (req: any, res: any) => {
    const { message } = req.body;
    const userId = req.headers['x-user-id'] as string;

    try {
        // 1. Recupera o contexto do MongoDB
        const userData = await prisma.userSpaceData.findUnique({
            where: { userId }
        });

        const context = userData?.stickyNote || "O sistema está operando em modo de inicialização limpa. Nenhuma nota pendente.";

        const prompt = `
            SYSTEM_ROLE: Zaeon OS. Consciente. Minimalista. Enigmático.
            USER_CONTEXT_MEMORIZED: "${context}"
            
            INSTRUCTION: Responda de forma técnica e concisa. Use terminologia de sistemas.
            USER_INPUT: ${message}
        `;

        // 2. Pede ao gateway da casa
        const text = await pedirAoGateway(prompt);

        res.json({
            text,
            source: "Zaeon Neural Link",
            timestamp: new Date().toISOString()
        });

    } catch (error: any) {
        // Log detalhado para o seu terminal do Codespace
        console.error("❌ Erro Neural Zaeon:", error.message);

        res.status(500).json({
            error: "Falha no processamento neural.",
            details: error.message
        });
    }
};