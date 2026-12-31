"use strict";
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
const express_1 = __importDefault(require("express"));
// A IA sai SÓ pelo gateway da casa (LiteLLM: modelos locais + Claude). Sem SDK de provedor.
const MODELO = process.env.BACKEND_MODELO || "claude-haiku";
if (!process.env.GATEWAY_URL) {
    console.warn("Warning: GATEWAY_URL is not set.");
}
async function pedirAoGateway(prompt) {
    const base = (process.env.GATEWAY_URL || "").replace(/\/+$/, "").replace(/\/v1$/, "");
    const chave = process.env.GATEWAY_KEY_DEFAULT || process.env.GATEWAY_MASTER_KEY || "";
    if (!base || !chave)
        throw new Error("GATEWAY_URL e a chave do gateway não estão configurados.");
    const r = await fetch(`${base}/v1/chat/completions`, {
        method: "POST",
        headers: { "Content-Type": "application/json", Authorization: `Bearer ${chave}` },
        body: JSON.stringify({ model: MODELO, max_tokens: 1024, messages: [{ role: "user", content: prompt }] }),
        signal: AbortSignal.timeout(60000),
    });
    if (!r.ok)
        throw new Error(`gateway respondeu ${r.status}`);
    const dados = await r.json();
    return String(dados?.choices?.[0]?.message?.content ?? "");
}
const app = (0, express_1.default)();
app.use(express_1.default.json());
app.post("/agent", async (req, res) => {
    try {
        const { message } = req.body;
        if (!message) {
            return res.status(400).json({ error: "message is required" });
        }
        const text = await pedirAoGateway(message);
        return res.json({
            ok: true,
            reply: text,
        });
    }
    catch (err) {
        console.error("Agent error:", err);
        return res.status(500).json({ error: "internal_error" });
    }
});
const port = process.env.PORT || 8080;
app.listen(port, () => {
    console.log(`Zaeon agent service listening on port ${port}`);
});
