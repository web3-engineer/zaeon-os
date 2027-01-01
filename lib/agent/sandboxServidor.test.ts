/**
 * O SERVIDOR DO SANDBOX RODANDO DE VERDADE (services/sandbox-codigo/server.py), numa porta local.
 * Os outros testes leem o arquivo; este sobe o processo e conversa com ele: o caderno guarda estado, não vaza
 * entre pessoas, morre no laço infinito, e o pedido malformado é recusado. Sem python3 na máquina, fica de fora.
 * O que este teste NÃO cobre: a separação por usuário do sistema (um caderno não lê a pasta do outro), que só
 * existe com o servidor rodando como root, no contêiner. Essa prova é feita no servidor (docs/INFRA_SERVICOS.md).
 */
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { spawn, spawnSync, type ChildProcess } from "node:child_process";
import { mkdtempSync, readdirSync, rmSync } from "node:fs";
import { createServer } from "node:net";
import { tmpdir } from "node:os";
import path from "node:path";

const temPython = spawnSync("python3", ["-c", "import sys; sys.exit(0 if sys.version_info >= (3, 9) else 1)"]).status === 0;
const portaLivre = () => new Promise<number>((ok) => { const s = createServer(); s.listen(0, "127.0.0.1", () => { const p = (s.address() as { port: number }).port; s.close(() => ok(p)); }); });
let servidor: ChildProcess | null = null, base = "", url = "";
type R = { ok: boolean; saida: string; erro: string; estourou: string | null; baixaveis: { nome: string; base64: string }[]; arquivos: { nome: string }[]; falhaDePacote: string | null; sessao: { guarda: boolean; nova: boolean; perdida: boolean } };
async function rodar(corpo: Record<string, unknown>): Promise<{ status: number; j: R & { erro: string } }> {
  const r = await fetch(`${url}/rodar`, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(corpo) });
  return { status: r.status, j: await r.json() };
}
const A = "a".repeat(32), B = "b".repeat(32), C = "c".repeat(32);

describe.skipIf(!temPython)("sandbox-codigo — o serviço rodando", () => {
  beforeAll(async () => {
    base = mkdtempSync(path.join(tmpdir(), "sandbox-teste-"));
    const porta = await portaLivre(); url = `http://127.0.0.1:${porta}`;
    servidor = spawn("python3", [path.resolve(__dirname, "../../services/sandbox-codigo/server.py")], { stdio: "ignore", env: { PATH: process.env.PATH ?? "", PORT: String(porta), SANDBOX_SEM_TOKEN: "1", SANDBOX_SEM_ISOLAMENTO: "1", SANDBOX_TEMPO_S: "3", SANDBOX_SESSOES: "2", SANDBOX_BASE: base } as unknown as NodeJS.ProcessEnv });
    for (let i = 0; i < 80; i++) { try { if ((await fetch(`${url}/health`)).ok) return; } catch { /* ainda subindo */ } await new Promise((r) => setTimeout(r, 150)); }
    throw new Error("o sandbox não subiu");
  }, 30_000);
  afterAll(() => { servidor?.kill("SIGKILL"); if (base) rmSync(base, { recursive: true, force: true }); });

  it("o caderno guarda variável e import entre rodadas, mostra a última expressão e sobrevive a um erro", async () => {
    const um = await rodar({ codigo: "import math\nx = 41", sessao: A }); expect(um.j).toMatchObject({ ok: true, saida: "", sessao: { guarda: true, nova: true, perdida: false } });
    const dois = await rodar({ codigo: "x + 1", sessao: A }); expect(dois.j).toMatchObject({ ok: true, saida: "42\n", sessao: { nova: false } });
    const erro = await rodar({ codigo: "1/0", sessao: A }); expect(erro.j.ok).toBe(false); expect(erro.j.erro).toContain("ZeroDivisionError"); expect(erro.j.erro).toContain('File "celula", line 1'); expect(erro.j.erro).not.toContain(base);
    expect((await rodar({ codigo: "print(math.floor(x / 2))", sessao: A })).j).toMatchObject({ ok: true, saida: "20\n", sessao: { nova: false, perdida: false } });
  }, 30_000);
  it("o que é de uma pessoa não aparece para outra, nem para a rodada sem caderno; reiniciar apaga", async () => {
    await rodar({ codigo: "segredo = 7", sessao: A });
    expect((await rodar({ codigo: "print('segredo' in dir())", sessao: B })).j.saida).toBe("False\n");
    const solta = await rodar({ codigo: "print('segredo' in dir())" }); expect(solta.j).toMatchObject({ saida: "False\n", sessao: { guarda: false } });
    expect((await rodar({ codigo: "print('segredo' in dir())", sessao: A, reiniciar: true })).j).toMatchObject({ saida: "False\n", sessao: { nova: true } });
    // a terceira pessoa expulsa o caderno parado há mais tempo (o teto deste teste é 2)
    await rodar({ codigo: "y = 1", sessao: B }); await rodar({ codigo: "z = 1", sessao: A }); await rodar({ codigo: "w = 1", sessao: C });
    expect((await rodar({ codigo: "print('y' in dir())", sessao: B })).j).toMatchObject({ saida: "False\n", sessao: { nova: true } });
  }, 30_000);
  it("entrada, arquivo de entrada, arquivo para baixar e arquivo que não é entregue", async () => {
    const r = await rodar({ codigo: "import sys\nprint(sys.stdin.read().upper(), open('d.txt').read())\nopen('t.csv','w').write('a,b\\n1,2\\n')\nn = open('x.bin','wb').write(b'1')", entrada: "oi", arquivos: [{ nome: "d.txt", texto: "dado" }], sessao: A });
    expect(r.j.saida).toBe("OI dado\n"); expect(r.j.baixaveis.map((b) => b.nome)).toEqual(["t.csv"]); expect(Buffer.from(r.j.baixaveis[0].base64, "base64").toString()).toBe("a,b\n1,2\n"); expect(r.j.arquivos.map((a) => a.nome)).toEqual(["x.bin"]);
    // na rodada seguinte o arquivo continua lá, mas só volta para baixar o que mudou
    const depois = await rodar({ codigo: "print(open('t.csv').read().count('\\n'))", sessao: A }); expect(depois.j.saida).toBe("2\n"); expect(depois.j.baixaveis).toEqual([]);
  }, 30_000);
  it("laço infinito e processo que se fecha encerram o caderno; a rodada seguinte começa do zero e nada sobra no disco", async () => {
    await rodar({ codigo: "v = 1", sessao: A });
    expect((await rodar({ codigo: "while True: pass", sessao: A })).j).toMatchObject({ ok: false, estourou: "tempo", sessao: { perdida: true } });
    expect((await rodar({ codigo: "print('v' in dir())", sessao: A })).j).toMatchObject({ saida: "False\n", sessao: { nova: true } });
    expect((await rodar({ codigo: "import os\nos._exit(0)", sessao: A })).j).toMatchObject({ ok: false, estourou: "encerrou", sessao: { perdida: true } });
    const solta = await rodar({ codigo: "import os\nprint(os.getcwd() != '/')" }); expect(solta.j.ok).toBe(true);
    expect(readdirSync(base).filter((n) => n.startsWith("sessao-")).length).toBeLessThanOrEqual(2);
  }, 30_000);
  it("recusa sessão, pacote e arquivo fora do formato; sem proxy configurado, não instala e diz por quê", async () => {
    for (const ruim of [{ codigo: "1", sessao: "../x" }, { codigo: "1", sessao: "A".repeat(32) }, { codigo: "1", pacotes: ["--index-url"] }, { codigo: "1", pacotes: ["git+https://fora.exemplo.org/x"] }, { codigo: "1", pacotes: ["a", "b", "c", "d"] }, { codigo: "1", arquivos: [{ nome: "../x", texto: "" }] }, { codigo: "" }])
      expect((await rodar(ruim)).status, JSON.stringify(ruim)).toBe(400);
    expect((await rodar({ codigo: "print(1)", pacotes: ["rich"] })).j).toMatchObject({ ok: true, saida: "1\n", falhaDePacote: "pacotes_desligado" });
    expect((await fetch(`${url}/rodar`)).status).toBe(404);
  }, 30_000);
  it("o caderno parado fica congelado: uma thread deixada em segundo plano não anda entre as células", async () => {
    await rodar({ codigo: "import threading, time\nn = 0\ndef conta():\n    global n\n    while True:\n        n += 1; time.sleep(0.01)\nthreading.Thread(target=conta, daemon=True).start()\ntime.sleep(0.2)\na = n", sessao: B, reiniciar: true });
    await new Promise((r) => setTimeout(r, 700));
    const r = await rodar({ codigo: "print(n - a < 30)", sessao: B }); expect(r.j.saida).toBe("True\n");   // 0,7 s parado = quase nenhuma volta
  }, 30_000);
  it("filho morto não fica ocupando vaga: o caderno recolhe no começo da célula seguinte e segue abrindo processo", async () => {
    await rodar({ codigo: "import os, time\nfor i in range(8):\n    if os.fork() == 0:\n        os._exit(0)\ntime.sleep(0.3)\nz = os.getpid()", sessao: C, reiniciar: true });
    const r = await rodar({ codigo: "import os\ntry:\n    os.waitpid(-1, os.WNOHANG); print('sobrou')\nexcept ChildProcessError:\n    print('limpo')", sessao: C }); expect(r.j.saida).toBe("limpo\n");
  }, 30_000);
  it("duas células do mesmo caderno ao mesmo tempo: a segunda é recusada, não roda fora de ordem", async () => {
    const lenta = rodar({ codigo: "import time\ntime.sleep(1)\nprint('a')", sessao: C, reiniciar: true });
    await new Promise((r) => setTimeout(r, 200));
    expect((await rodar({ codigo: "print('b')", sessao: C })).status).toBe(429); expect((await lenta).j.saida).toBe("a\n");
  }, 30_000);
  it("o teto de disco vale durante a célula: encher a pasta encerra a rodada antes do fim", async () => {
    const r = await rodar({ codigo: "import time\nfor i in range(40):\n    open(f'g{i}.bin','wb').write(b'0' * 6_000_000)\ntime.sleep(2.5)\nprint('fim')" });
    expect(r.j).toMatchObject({ ok: false, estourou: "disco" }); expect(r.j.saida).not.toContain("fim");
  }, 30_000);
});
