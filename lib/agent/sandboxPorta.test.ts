/**
 * A PORTA DO SANDBOX RODANDO DE VERDADE (services/sandbox-porta/server.py), numa porta local, na frente de um
 * destino de mentira. Confere o que a leitura do arquivo não garante: os bytes passam nos dois sentidos, a
 * resposta chega a quem encerrou o envio antes, e lotada ela responde "ocupado" em vez de derrubar a conexão.
 * O que este teste NÃO cobre: a recusa de quem chega pelo lado do sandbox, que depende de duas redes de verdade
 * (aqui tudo é o laço local). Essa prova é feita no servidor (docs/INFRA_SERVICOS.md). Sem python3, fica de fora.
 */
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { spawn, spawnSync, type ChildProcess } from "node:child_process";
import { connect, createServer, type Server, type Socket } from "node:net";
import path from "node:path";

const temPython = spawnSync("python3", ["-c", "import sys; sys.exit(0 if sys.version_info >= (3, 9) else 1)"]).status === 0;
const portaLivre = () => new Promise<number>((ok) => { const s = createServer(); s.listen(0, "127.0.0.1", () => { const p = (s.address() as { port: number }).port; s.close(() => ok(p)); }); });
let porta: ChildProcess | null = null, destino: Server | null = null, p = 0;
const abertas: Socket[] = [];
/** manda um texto e devolve tudo que voltar até a conexão fechar */
const conversar = (texto: string, encerrarEnvio: boolean) => new Promise<string>((ok, falha) => {
  const s = connect(p, "127.0.0.1"); let tudo = "";
  s.on("data", (d) => { tudo += d.toString(); }); s.on("close", () => ok(tudo)); s.on("error", falha);
  s.on("connect", () => { if (encerrarEnvio) s.end(texto); else s.write(texto); });
});

describe.skipIf(!temPython)("sandbox-porta — o serviço rodando", () => {
  beforeAll(async () => {
    // destino de mentira: só responde DEPOIS de o envio terminar (ou ao ver "fim"), devolvendo o que recebeu em maiúsculas
    destino = createServer({ allowHalfOpen: true }, (s) => { let tudo = ""; const responder = () => s.end(`eco:${tudo.toUpperCase()}`); s.on("data", (d) => { tudo += d.toString(); if (tudo.endsWith("fim")) responder(); }); s.on("end", () => { if (!tudo.endsWith("fim")) setTimeout(responder, 150); }); s.on("error", () => undefined); });
    const pd = await portaLivre(); await new Promise<void>((ok) => destino!.listen(pd, "127.0.0.1", ok));
    p = await portaLivre();
    porta = spawn("python3", [path.resolve(__dirname, "../../services/sandbox-porta/server.py")], { stdio: "ignore", env: { PATH: process.env.PATH ?? "", PORT: String(p), PORTA_DESTINO: `127.0.0.1:${pd}`, PORTA_MAX_CONEXOES: "2" } as unknown as NodeJS.ProcessEnv });
    for (let i = 0; i < 80; i++) { try { await new Promise<void>((ok, falha) => { const s = connect(p, "127.0.0.1", () => { s.destroy(); ok(); }); s.on("error", falha); }); return; } catch { await new Promise((r) => setTimeout(r, 100)); } }
    throw new Error("a porta não subiu");
  }, 30_000);
  afterAll(() => { for (const s of abertas) s.destroy(); porta?.kill("SIGKILL"); destino?.close(); });

  it("repassa os bytes nos dois sentidos", async () => {
    expect(await conversar("ola fim", false)).toBe("eco:OLA FIM");
  }, 15_000);
  it("quem encerra o envio antes ainda recebe a resposta (a porta fecha só a escrita do outro lado)", async () => {
    expect(await conversar("meio fechado", true)).toBe("eco:MEIO FECHADO");
  }, 15_000);
  it("lotada, responde 429 `ocupado` (o mesmo recado do sandbox) em vez de derrubar a conexão", async () => {
    for (let i = 0; i < 2; i++) await new Promise<void>((ok) => { const s = connect(p, "127.0.0.1", () => ok()); abertas.push(s); s.on("error", () => undefined); });
    await new Promise((r) => setTimeout(r, 200));
    const r = await fetch(`http://127.0.0.1:${p}/rodar`, { method: "POST", body: "{}" });
    expect(r.status).toBe(429); expect(await r.json()).toEqual({ erro: "ocupado" });
    for (const s of abertas.splice(0)) s.destroy();
    await new Promise((r2) => setTimeout(r2, 300));
    expect(await conversar("livre fim", false)).toBe("eco:LIVRE FIM");   // as vagas voltam quando as conexões fecham
  }, 15_000);
});
