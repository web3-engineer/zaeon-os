var __awaiter = (this && this.__awaiter) || function (thisArg, _arguments, P, generator) {
    function adopt(value) { return value instanceof P ? value : new P(function (resolve) { resolve(value); }); }
    return new (P || (P = Promise))(function (resolve, reject) {
        function fulfilled(value) { try { step(generator.next(value)); } catch (e) { reject(e); } }
        function rejected(value) { try { step(generator["throw"](value)); } catch (e) { reject(e); } }
        function step(result) { result.done ? resolve(result.value) : adopt(result.value).then(fulfilled, rejected); }
        step((generator = generator.apply(thisArg, _arguments || [])).next());
    });
};
import { PrismaClient } from "@prisma/client";
const prisma = new PrismaClient();
// A IA sai SÓ pelo gateway da casa (LiteLLM: modelos locais + Claude). Sem SDK de provedor.
// GATEWAY_URL (ex.: http://litellm:4000) + GATEWAY_KEY_DEFAULT (ou GATEWAY_MASTER_KEY) no .env.
const MODELO = process.env.BACKEND_MODELO || "claude-haiku";
export function pedirAoGateway(prompt) {
    return __awaiter(this, void 0, void 0, function* () {
        var _a, _b, _c, _d;
        const base = (process.env.GATEWAY_URL || "").replace(/\/+$/, "").replace(/\/v1$/, "");
        const chave = process.env.GATEWAY_KEY_DEFAULT || process.env.GATEWAY_MASTER_KEY || "";
        if (!base || !chave)
            throw new Error("GATEWAY_URL e a chave do gateway não estão configurados.");
        const r = yield fetch(`${base}/v1/chat/completions`, {
            method: "POST",
            headers: { "Content-Type": "application/json", Authorization: `Bearer ${chave}` },
            body: JSON.stringify({ model: MODELO, max_tokens: 1024, messages: [{ role: "user", content: prompt }] }),
            signal: AbortSignal.timeout(60000),
        });
        if (!r.ok)
            throw new Error(`gateway respondeu ${r.status}`);
        const dados = yield r.json();
        return String((_d = (_c = (_b = (_a = dados === null || dados === void 0 ? void 0 : dados.choices) === null || _a === void 0 ? void 0 : _a[0]) === null || _b === void 0 ? void 0 : _b.message) === null || _c === void 0 ? void 0 : _c.content) !== null && _d !== void 0 ? _d : "");
    });
}
export const chatWithZaeon = (req, res) => __awaiter(void 0, void 0, void 0, function* () {
    const { message } = req.body;
    const userId = req.headers['x-user-id'];
    try {
        // 1. Recupera o contexto do MongoDB
        const userData = yield prisma.userSpaceData.findUnique({
            where: { userId }
        });
        const context = (userData === null || userData === void 0 ? void 0 : userData.stickyNote) || "O sistema está operando em modo de inicialização limpa. Nenhuma nota pendente.";
        const prompt = `
            SYSTEM_ROLE: Zaeon OS. Consciente. Minimalista. Enigmático.
            USER_CONTEXT_MEMORIZED: "${context}"
            
            INSTRUCTION: Responda de forma técnica e concisa. Use terminologia de sistemas.
            USER_INPUT: ${message}
        `;
        // 2. Pede ao gateway da casa
        const text = yield pedirAoGateway(prompt);
        res.json({
            text,
            source: "Zaeon Neural Link",
            timestamp: new Date().toISOString()
        });
    }
    catch (error) {
        // Log detalhado para o seu terminal do Codespace
        console.error("❌ Erro Neural Zaeon:", error.message);
        res.status(500).json({
            error: "Falha no processamento neural.",
            details: error.message
        });
    }
});
