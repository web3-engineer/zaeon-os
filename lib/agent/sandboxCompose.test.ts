/**
 * "O sandbox de código não tem rede de saída nem credencial" provado lendo o compose, o Dockerfile e o serviço.
 * A garantia é a AUSÊNCIA de coisas (env_file, volume, porta, rede comum): se alguém acrescentar uma delas para
 * "facilitar", nada no comportamento muda até o dia em que vazar. Este teste é o que muda.
 */
import { describe, expect, it } from "vitest";
import { readFileSync } from "node:fs";
import path from "node:path";

const raiz = path.resolve(__dirname, "../..");
const ler = (p: string) => readFileSync(path.join(raiz, p), "utf8");
const compose = ler("docker-compose.beta.yml"), wf = ler(".github/workflows/deploy.yml"), dockerfile = ler("services/sandbox-codigo/Dockerfile"), servidor = ler("services/sandbox-codigo/server.py"), pacotes = ler("services/sandbox-codigo/requirements.txt");
function servico(nome: string): string {
  const linhas = compose.split("\n"), i = linhas.findIndex((l) => l === `  ${nome}:`);
  if (i < 0) return "";
  const out: string[] = [];
  for (const l of linhas.slice(i + 1)) { if (/^ {2}\S/.test(l) || /^\S/.test(l)) break; out.push(l); }
  return out.filter((l) => !/^\s*#/.test(l)).join("\n");
}
const sandbox = servico("sandbox-codigo");

describe("docker-compose — sandbox-codigo", () => {
  it("existe, sem porta pública, sem env_file, sem volume e sem perfil (sobe junto com o site)", () => {
    expect(sandbox).not.toBe(""); expect(sandbox).toMatch(/expose:\s*\["8790"\]/);
    for (const proibido of [/^\s*ports:/m, /env_file/, /^\s*volumes:/m, /profiles:/, /privileged/, /network_mode/, /docker\.sock/]) expect(sandbox).not.toMatch(proibido);
  });
  it("a única rede é a interna, e ela é `internal` (sem rota para fora)", () => {
    expect(sandbox).toMatch(/networks:\s*\[sandbox_interna\]/);
    expect(compose).toMatch(/\nnetworks:\n {2}sandbox_interna:\n {4}internal: true\n/);
    for (const quem of ["web", "worker"]) expect(servico(quem), quem).toMatch(/networks:\s*\[default, sandbox_interna\]/);
    // ninguém além do web, do worker e do próprio sandbox entra nessa rede
    expect(compose.split("\n").filter((l) => !/^\s*#/.test(l) && /networks:.*sandbox_interna/.test(l))).toHaveLength(3);
  });
  it("endurecido: raiz só de leitura, sem capacidades, sem ganhar privilégio, /tmp em memória, tetos de processo, CPU e memória", () => {
    for (const exigido of [/read_only:\s*true/, /cap_drop:\s*\[ALL\]/, /no-new-privileges:true/, /tmpfs:\s*\["\/tmp:size=256m,mode=1777"\]/, /pids_limit:\s*128/, /cpus:\s*1\.5/, /mem_limit:\s*1g/]) expect(sandbox).toMatch(exigido);
  });
  it("nenhuma credencial da casa chega nele: só as variáveis do próprio serviço", () => {
    const nomes = [...sandbox.matchAll(/^\s{6}([A-Z_]+):/gm)].map((m) => m[1]).sort();
    expect(nomes).toEqual(["SANDBOX_SEM_TOKEN", "SANDBOX_TEMPO_S", "SANDBOX_TOKEN"]);
  });
  it("o web e o worker apontam para ele por padrão, e o deploy o sobe junto", () => {
    for (const quem of ["web", "worker"]) expect(servico(quem), quem).toMatch(/SANDBOX_URL:\s*\$\{SANDBOX_URL-http:\/\/sandbox-codigo:8790\}/);
    expect(wf).toMatch(/SERVICES="[^"]*\bsandbox-codigo\b[^"]*"/);
  });
});

describe("sandbox-codigo — a imagem e o serviço", () => {
  it("não roda como root, fixa as versões e só instala pacote pronto (sem compilar nada no servidor)", () => {
    expect(dockerfile).toMatch(/^USER 10001$/m); expect(dockerfile).toMatch(/--only-binary=:all:/); expect(dockerfile).toMatch(/^FROM python:3\.13-slim$/m);
    const linhas = pacotes.trim().split("\n").filter((l) => !l.startsWith("#")); expect(linhas.length).toBeGreaterThanOrEqual(16); // comentário pode; pacote sem versão exata, não
    for (const l of linhas) expect(l, l).toMatch(/^[a-z0-9-]+==\d+\.\d+(\.\d+)?$/);
  });
  it("o serviço falha fechado sem token, mata o grupo de processos e apaga a pasta da rodada", () => {
    expect(servidor).toMatch(/return SEM_TOKEN/); expect(servidor).toMatch(/hmac\.compare_digest/);
    expect(servidor).toMatch(/start_new_session=True/); expect(servidor).toMatch(/os\.killpg\(p\.pid, signal\.SIGKILL\)/); expect(servidor).toMatch(/shutil\.rmtree\(pasta, ignore_errors=True\)/);
    expect(servidor).toMatch(/"-I"/); expect(servidor).not.toMatch(/^import (requests|urllib)/m); expect(servidor).toMatch(/def log_message\(self, \*_\):/);
  });
});
