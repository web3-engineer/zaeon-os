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
const proxyPy = ler("services/pypi-proxy/server.py"), proxyDocker = ler("services/pypi-proxy/Dockerfile");
function servico(nome: string): string {
  const linhas = compose.split("\n"), i = linhas.findIndex((l) => l === `  ${nome}:`);
  if (i < 0) return "";
  const out: string[] = [];
  for (const l of linhas.slice(i + 1)) { if (/^ {2}\S/.test(l) || /^\S/.test(l)) break; out.push(l); }
  return out.filter((l) => !/^\s*#/.test(l)).join("\n");
}
const sandbox = servico("sandbox-codigo"), proxy = servico("pypi-proxy");

describe("docker-compose — sandbox-codigo", () => {
  it("existe, sem porta pública, sem env_file, sem volume e sem perfil (sobe junto com o site)", () => {
    expect(sandbox).not.toBe(""); expect(sandbox).toMatch(/expose:\s*\["8790"\]/);
    for (const proibido of [/^\s*ports:/m, /env_file/, /^\s*volumes:/m, /profiles:/, /privileged/, /network_mode/, /docker\.sock/]) expect(sandbox).not.toMatch(proibido);
  });
  it("o site chama o sandbox por uma porta de mão única: web e worker não dividem rede com ele", () => {
    const porta = servico("sandbox-porta"), portaPy = ler("services/sandbox-porta/server.py"), portaDocker = ler("services/sandbox-porta/Dockerfile");
    expect(porta).toMatch(/networks:\s*\[sandbox_porta, sandbox_interna\]/); expect(compose).toMatch(/\n {2}sandbox_porta:\n {4}internal: true\n/);
    for (const quem of ["web", "worker"]) { expect(servico(quem), quem).toMatch(/networks:\s*\[default, sandbox_porta\]/); expect(servico(quem), quem).not.toMatch(/networks:.*sandbox_(interna|pacotes)/); }
    // em cada rede do sandbox ele só tem UM vizinho: a porta numa, o proxy do PyPI na outra
    expect(compose.split("\n").filter((l) => !/^\s*#/.test(l) && /networks:.*sandbox_interna/.test(l))).toHaveLength(2);
    // na rede das portas: web, worker, a porta do sandbox e a do LaTeX (lib/docs/latexCompose.test.ts)
    expect(compose.split("\n").filter((l) => !/^\s*#/.test(l) && /networks:.*sandbox_porta/.test(l))).toHaveLength(4);
    expect(porta).not.toMatch(/\bdefault\b/);   // a porta não tem rota para fora nem para o resto da casa
    for (const exigido of [/read_only:\s*true/, /cap_drop:\s*\[ALL\]/, /no-new-privileges:true/, /pids_limit:\s*32/, /mem_limit:\s*64m/]) expect(porta).toMatch(exigido);
    for (const proibido of [/^\s*ports:/m, /env_file/, /^\s*volumes:/m, /privileged/, /network_mode/, /cap_add/]) expect(porta).not.toMatch(proibido);
    expect([...porta.matchAll(/^\s{6}([A-Z_]+):/gm)].map((m) => m[1])).toEqual(["PORTA_DESTINO"]); expect(porta).toMatch(/PORTA_DESTINO: sandbox-codigo:8790/);
    // o destino é fixo (configuração), nunca lido da conexão; e nada do que passa vai para o log
    expect(portaPy).toContain("asyncio.open_connection(*destino())"); expect(portaPy.match(/print\(/g)).toHaveLength(1);
    // quem chega pelo lado do sandbox é fechado ANTES de contar como conexão aberta; sem saber o lado, recusa
    expect(portaPy).toMatch(/async def atender\(leitor, escritor\):\n {4}if veio_do_sandbox\(escritor\):\n {8}anotar\("veio_do_sandbox"\)\n {8}return await fechar\(escritor\)/); expect(portaPy).toContain("return lado is None or chegou == lado"); expect(portaPy).not.toMatch(/import .*\b(http|urllib|subprocess)\b/);
    expect(portaDocker).toMatch(/^USER 10003$/m); expect(wf).toMatch(/SERVICES="[^"]*\bsandbox-porta\b[^"]*"/);
  });
  it("as duas redes dele são `internal` (sem rota para fora): a da porta e a do proxy do PyPI", () => {
    expect(sandbox).toMatch(/networks:\s*\[sandbox_interna, sandbox_pacotes\]/);
    expect(compose).toMatch(/\n {2}sandbox_interna:\n {4}internal: true\n/); expect(compose).toMatch(/\n {2}sandbox_pacotes:\n {4}internal: true\n/);
    // na rede dos pacotes só estão o sandbox e o proxy
    expect(compose.split("\n").filter((l) => !/^\s*#/.test(l) && /networks:.*sandbox_pacotes/.test(l))).toHaveLength(2);
  });
  it("endurecido: raiz só de leitura, sem capacidades, sem ganhar privilégio, /tmp em memória, tetos de processo, CPU e memória", () => {
    for (const exigido of [/read_only:\s*true/, /cap_drop:\s*\[ALL\]/, /no-new-privileges:true/, /tmpfs:\s*\["\/tmp:size=512m,mode=1777"\]/, /pids_limit:\s*256/, /cpus:\s*1\.5/, /mem_limit:\s*3g/]) expect(sandbox).toMatch(exigido);
    // o servidor é root só com as cinco capacidades de separar os cadernos; nenhuma outra entra sem este teste mudar
    expect(sandbox).toMatch(/user:\s*"0:0"/); expect(sandbox).toMatch(/^\s{4}init: true$/m); expect(servidor.match(/enterrar\((?:self|nucleo)\.uid/g)).toHaveLength(4); expect(servidor).toContain("while os.waitpid(-1, os.WNOHANG)[0]:"); expect(sandbox).toMatch(/cap_add:\s*\[SETUID, SETGID, CHOWN, DAC_OVERRIDE, KILL\]/);
    for (const perigosa of ["SYS_ADMIN", "NET_ADMIN", "NET_RAW", "SYS_PTRACE", "SYS_MODULE", "DAC_READ_SEARCH"]) expect(sandbox).not.toContain(perigosa);
  });
  it("nenhuma credencial da casa chega nele: só as variáveis do próprio serviço", () => {
    const nomes = [...sandbox.matchAll(/^\s{6}([A-Z_]+):/gm)].map((m) => m[1]).sort();
    expect(nomes).toEqual(["SANDBOX_PYPI_URL", "SANDBOX_SEM_TOKEN", "SANDBOX_SESSAO_TTL_S", "SANDBOX_SESSOES", "SANDBOX_TEMPO_S", "SANDBOX_TOKEN"]);
  });
  it("o web e o worker apontam para ele por padrão, e o deploy o sobe junto", () => {
    for (const quem of ["web", "worker"]) expect(servico(quem), quem).toMatch(/SANDBOX_URL:\s*\$\{SANDBOX_URL-http:\/\/sandbox-porta:8790\}/);
    expect(wf).toMatch(/SERVICES="[^"]*\bsandbox-codigo\b[^"]*"/);
  });
});

describe("docker-compose — pypi-proxy (a única porta do sandbox para fora)", () => {
  it("sem porta pública, sem env_file, sem volume, sem credencial; endurecido; sobe junto com o site", () => {
    expect(proxy).not.toBe(""); expect(proxy).toMatch(/expose:\s*\["8791"\]/); expect(proxy).toMatch(/networks:\s*\[default, sandbox_pacotes\]/);
    for (const proibido of [/^\s*ports:/m, /env_file/, /^\s*volumes:/m, /profiles:/, /privileged/, /network_mode/, /docker\.sock/]) expect(proxy).not.toMatch(proibido);
    for (const exigido of [/read_only:\s*true/, /cap_drop:\s*\[ALL\]/, /no-new-privileges:true/, /mem_limit:\s*128m/]) expect(proxy).toMatch(exigido);
    expect([...proxy.matchAll(/^\s{6}([A-Z_]+):/gm)].map((m) => m[1])).toEqual(["PYPI_MAX_MB", "PYPI_PERMITIDOS"]);
    expect(wf).toMatch(/SERVICES="[^"]*\bpypi-proxy\b[^"]*"/); expect(sandbox).toMatch(/SANDBOX_PYPI_URL:\s*\$\{SANDBOX_PYPI_URL-http:\/\/pypi-proxy:8791\}/);
  });
  it("o serviço só faz GET, só para os dois destinos fixos, só pacote pronto, sem seguir redirecionamento e sem registrar o pedido", () => {
    expect(proxyDocker).toMatch(/^USER 10002$/m); expect(proxyDocker).not.toMatch(/pip install/);
    expect(proxyPy).toContain('INDICE, ARQUIVOS = "https://pypi.org", "https://files.pythonhosted.org"');
    expect((proxyPy.match(/https?:\/\/[a-z0-9.-]+/g) ?? []).filter((u) => !/pypi\.org|files\.pythonhosted\.org/.test(u))).toEqual([]);
    expect(proxyPy).not.toMatch(/def do_(POST|PUT|DELETE|PATCH|CONNECT)/); expect(proxyPy).toContain('\\.whl(?:\\.metadata)?$');
    expect(proxyPy).toMatch(/def redirect_request\(self, \*_\):\n {8}return None/); expect(proxyPy).toMatch(/def log_message\(self, \*_\):\n {8}pass/); const ultimoUser = (d: string) => [...ler(`services/${d}/Dockerfile`).matchAll(/^USER\s+(\S+)\s*$/gm)].map((m) => m[1]).pop();
    expect(ultimoUser("pypi-proxy")).toMatch(/^10002(:\d+)?$/); expect(ultimoUser("sandbox-porta")).toMatch(/^10003(:\d+)?$/); expect(ultimoUser("sandbox-codigo")).toBe("0");   // o USER que vale é o último do arquivo
    for (const d of ["pypi-proxy", "sandbox-codigo", "sandbox-porta"]) expect(readFileSync(path.resolve(__dirname, `../../services/${d}/Dockerfile`), "utf8")).not.toMatch(/useradd|adduser/);   // nome de usuário pode já existir na imagem base
    expect(proxyPy).toContain('"sha256"');
    // o log de falha é só um contador: nunca o nome do pacote nem o caminho pedido
    expect(proxyPy).toContain('print(json.dumps({"servico": "pypi-proxy", "falha": tipo, "vezes": n})'); expect(proxyPy.match(/print\(/g)).toHaveLength(1);
    expect(proxyPy).toContain("if m and PERMITIDOS and normal(m.group(1)) not in PERMITIDOS:");
  });
});

describe("sandbox-codigo — a imagem e o serviço", () => {
  it("o código nunca roda como root: cada núcleo nasce com um usuário só dele, sem grupo extra, e sem root não há caderno", () => {
    expect(dockerfile).toMatch(/^USER 0$/m);
    expect(servidor).toContain('return {"user": uid, "group": uid, "extra_groups": []} if ISOLADO else {}'); expect(servidor).toContain("self.vaga, self.uid = vaga, UID_BASE + vaga");
    expect(servidor.match(/\*\*como\((?:self|nucleo)\.uid\)/g)).toHaveLength(2);   // o núcleo e o pip: os dois únicos processos que rodam coisa da pessoa
    expect(servidor.match(/subprocess\.(?:Popen|run)\(/g)).toHaveLength(2);
    expect(servidor).toContain("guardar = bool(sessao) and SESSOES > 0 and (ISOLADO or SEM_ISOLAMENTO)"); expect(sandbox).not.toContain("SANDBOX_SEM_ISOLAMENTO");
    expect(servidor).toContain("signal.SIGSTOP if parar else signal.SIGCONT"); expect(servidor.match(/getattr\(os, "O_NOFOLLOW", 0\)/g)).toHaveLength(2); expect(servidor).toContain('cmd += ["--", *pacotes]');
  });
  it("fixa as versões e só instala pacote pronto (sem compilar nada no servidor)", () => { expect(dockerfile).toMatch(/--only-binary=:all:/); expect(dockerfile).toMatch(/^FROM python:3\.13-slim$/m);
    const linhas = pacotes.trim().split("\n").filter((l) => !l.startsWith("#")); expect(linhas.length).toBeGreaterThanOrEqual(33); // comentário pode; pacote sem versão exata, não
    for (const l of linhas) expect(l, l).toMatch(/^[a-z0-9-]+==\d+\.\d+(\.\d+)?$/);
  });
  it("o serviço falha fechado sem token, mata o grupo de processos e apaga a pasta da rodada", () => {
    expect(servidor).toMatch(/return SEM_TOKEN/); expect(servidor).toMatch(/hmac\.compare_digest/);
    expect(servidor).toMatch(/start_new_session=True/); expect(servidor).toMatch(/os\.killpg\(self\.p\.pid, signal\.SIGKILL\)/); expect(servidor).toMatch(/shutil\.rmtree\(self\.pasta, ignore_errors=True\)/);
    expect(servidor).toMatch(/"-I"/); expect(servidor).not.toMatch(/^import (requests|urllib)/m); expect(servidor).toMatch(/def log_message\(self, \*_\):/);
  });
  it("o caderno tem prazo e teto; o pip só instala pacote pronto, pelo proxy, com as versões da imagem travadas", () => {
    expect(servidor).toContain("agora - n.usado > SESSAO_TTL_S"); expect(servidor).toContain("len(NUCLEOS) >= SESSOES"); expect(servidor.match(/tamanho_da_pasta\((?:self|nucleo)\.pasta\) > PASTA_MB/g)).toHaveLength(3);   // durante a célula, durante o pip e no fim
    expect(servidor).toContain('if not PYPI:\n        return [], "pacotes_desligado"'); expect(servidor).toContain('"--only-binary=:all:"'); expect(servidor).toContain('"--index-url", PYPI + "/simple"'); expect(servidor).toContain('"--constraint", RESTRICOES');
    // o nome do pacote não pode virar opção do pip nem endereço; a sessão é só hexadecimal
    expect(servidor).toContain('PACOTE = re.compile(r"^[A-Za-z0-9]'); expect(servidor).toContain('SESSAO = re.compile(r"^[a-f0-9]{16,64}$")');
  });
});
