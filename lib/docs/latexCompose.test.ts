/**
 * "O compilador de LaTeX não tem rede de saída nem credencial, e um documento não mexe no de outra pessoa",
 * provado lendo o compose, o Dockerfile e o serviço. A garantia é a AUSÊNCIA de coisas (env_file, volume, porta,
 * rede comum) e três linhas do servidor: se alguém mudar uma delas para "facilitar", este teste é o que muda.
 */
import { describe, expect, it } from "vitest";
import { readFileSync } from "node:fs";
import path from "node:path";

const raiz = path.resolve(__dirname, "../..");
const ler = (p: string) => readFileSync(path.join(raiz, p), "utf8");
const compose = ler("docker-compose.beta.yml"), wf = ler(".github/workflows/deploy.yml"), dockerfile = ler("services/latex/Dockerfile"), servidor = ler("services/latex/server.py");
function servico(nome: string): string {
  const linhas = compose.split("\n"), i = linhas.findIndex((l) => l === `  ${nome}:`);
  if (i < 0) return "";
  const out: string[] = [];
  for (const l of linhas.slice(i + 1)) { if (/^ {2}\S/.test(l) || /^\S/.test(l)) break; out.push(l); }
  return out.filter((l) => !/^\s*#/.test(l)).join("\n");
}
const latex = servico("latex"), porta = servico("latex-porta");

describe("docker-compose — latex", () => {
  it("existe, sem porta pública, sem env_file, sem volume e sem perfil (sobe junto com o site)", () => {
    expect(latex).not.toBe(""); expect(latex).toMatch(/expose:\s*\["8792"\]/);
    for (const proibido of [/^\s*ports:/m, /env_file/, /^\s*volumes:/m, /profiles:/, /privileged/, /network_mode/, /docker\.sock/]) expect(latex).not.toMatch(proibido);
    expect(wf).toMatch(/SERVICES="[^"]*\blatex\b[^"]*\blatex-porta\b[^"]*"/);
  });
  it("a única rede dele é interna e o único vizinho é a porta de mão única", () => {
    expect(latex).toMatch(/networks:\s*\[latex_interna\]/); expect(compose).toMatch(/\n {2}latex_interna:\n {4}internal: true\n/);
    expect(compose.split("\n").filter((l) => !/^\s*#/.test(l) && /networks:.*latex_interna/.test(l))).toHaveLength(2);
    expect(porta).toMatch(/networks:\s*\[sandbox_porta, latex_interna\]/); expect(porta).toMatch(/PORTA_DESTINO: latex:8792/); expect(porta).not.toMatch(/\bdefault\b/);
    expect(porta).toMatch(/context: \.\/services\/sandbox-porta/);   // a mesma porta do sandbox: recusa quem chega pelo lado do destino
    for (const exigido of [/read_only:\s*true/, /cap_drop:\s*\[ALL\]/, /no-new-privileges:true/, /pids_limit:\s*32/, /mem_limit:\s*64m/]) expect(porta).toMatch(exigido);
    for (const proibido of [/^\s*ports:/m, /env_file/, /^\s*volumes:/m, /privileged/, /network_mode/, /cap_add/]) expect(porta).not.toMatch(proibido);
    expect([...porta.matchAll(/^\s{6}([A-Z_]+):/gm)].map((m) => m[1])).toEqual(["PORTA_DESTINO"]);
    // web e worker chamam pela porta, nunca direto
    for (const quem of ["web", "worker"]) { expect(servico(quem), quem).toMatch(/LATEX_URL: \$\{LATEX_URL-http:\/\/latex-porta:8790\}/); expect(servico(quem), quem).not.toMatch(/networks:.*latex_interna/); }
  });
  it("endurecido: raiz só de leitura, só as cinco capacidades, /tmp de root e fechado, tetos de processo, CPU e memória", () => {
    for (const exigido of [/read_only:\s*true/, /cap_drop:\s*\[ALL\]/, /cap_add:\s*\[SETUID, SETGID, CHOWN, DAC_OVERRIDE, KILL\]/, /no-new-privileges:true/, /tmpfs:\s*\["\/tmp:size=384m,mode=0755"\]/, /pids_limit:\s*128/, /cpus:\s*2/, /mem_limit:\s*1g/, /user:\s*"0:0"/, /^\s{4}init: true$/m]) expect(latex).toMatch(exigido);
    for (const perigosa of ["SYS_ADMIN", "NET_ADMIN", "NET_RAW", "SYS_PTRACE", "SYS_MODULE", "DAC_READ_SEARCH"]) expect(latex).not.toContain(perigosa);
  });
  it("nenhuma credencial da casa chega nele: só as variáveis do próprio serviço", () => {
    expect([...latex.matchAll(/^\s{6}([A-Z_]+):/gm)].map((m) => m[1]).sort()).toEqual(["LATEX_SEM_TOKEN", "LATEX_TEMPO_S", "LATEX_TOKEN", "LATEX_VAGAS"]);
  });
});

describe("services/latex — a imagem e o servidor", () => {
  it("versões e conferências fixas: o build falha se o Tectonic ou o TeX Live baixado não for o esperado", () => {
    expect(dockerfile).toMatch(/ARG TECTONIC_VERSAO=0\.15\.0/); expect(dockerfile).toMatch(/ARG TECTONIC_SHA256=[a-f0-9]{64}/); expect(dockerfile).toMatch(/ARG PACOTES_SHA256=[a-f0-9]{64}/);
    expect(dockerfile.match(/sha256sum -c -/g)).toHaveLength(2);
    // o formato é gerado no build SEM rede: o que faltar no pacote aparece no build, não na compilação de alguém
    expect(dockerfile).toMatch(/tectonic --untrusted --only-cached --bundle \/opt\/texlive[^\n]*aquecimento\.tex/);
    expect(dockerfile).toMatch(/^USER 0$/m);
  });
  it("o documento é código que não é nosso: sem comando de sistema, sem rede, um usuário por compilação", () => {
    expect(servidor).toContain('[TECTONIC, "--untrusted", "--only-cached", "--bundle", PACOTES,');
    expect(servidor).not.toMatch(/shell-escape|shell=True|os\.system/);
    // servidor com threads: nenhum Python entre o fork e o exec; os tetos entram no lançador, que vira o Tectonic
    expect(servidor).not.toContain("preexec_fn"); expect(servidor).toContain('[sys.executable, "-I", "-S", LANCADOR,');
    expect(ler("services/latex/lancar.py")).toMatch(/resource\.RLIMIT_CPU[\s\S]*os\.execvp\(programa\[0\], programa\)/); expect(dockerfile).toMatch(/^COPY server\.py lancar\.py \.\/$/m);
    // o /tmp é de todos: a pasta de cada compilação tem teto e quem passa é interrompido
    expect(servidor).toMatch(/elif tamanho_da_pasta\(pasta\) > MAX_PASTA:\n\s+estourou = "disco"/);
    // nasce como o usuário da vaga, sem grupo extra; sem isolamento o serviço recusa (a não ser no teste)
    expect(servidor).toContain('**({"user": uid, "group": uid, "extra_groups": []} if ISOLADO else {})'); expect(servidor).toContain("uid = PRIMEIRO_UID + vaga");
    expect(servidor).toMatch(/if not \(ISOLADO or SEM_ISOLAMENTO\):[^\n]*\n\s+return self\.responder\(503, \{"erro": "sem_isolamento"\}\)/);
    // a pasta é só dela (700/600) e some no fim, junto com o que sobrou daquele usuário
    expect(servidor).toContain("os.chmod(pasta, 0o700)"); expect(servidor).toMatch(/finally:\n\s+faxina\(uid, pasta\)/); expect(servidor).toContain("os.killpg(p.pid, signal.SIGKILL)");
    // o ambiente da compilação é montado do zero: nada do ambiente do serviço (nem o token) passa
    expect(servidor).toMatch(/ambiente = \{"PATH": [^\n]*"HOME": pasta/); expect(servidor).not.toMatch(/env=os\.environ|\*\*os\.environ/);
  });
  it("sem token e sem o opt-in da rede interna, fechado; e nada do documento vai para o log", () => {
    expect(servidor).toMatch(/return SEM_TOKEN\s+# sem token e sem o opt-in da rede interna: FECHADO/);
    expect(servidor).toMatch(/def log_message\(self, \*_\):[^\n]*\n\s+pass/);
    // só dois print: a linha de partida e a falha do serviço (tipo do erro e linha deste arquivo)
    expect(servidor.match(/print\(/g)).toHaveLength(2);
  });
  it("nomes de arquivo sem caminho, imagem conferida pelos bytes, principal que ninguém sobrescreve", () => {
    expect(servidor).toContain('NOME_DE_TEXTO = re.compile(r"^[A-Za-z0-9]'); expect(servidor).toContain("not magia(nome.rsplit"); expect(servidor).toContain('gravar, vistos = [], {PRINCIPAL}');
    expect(servidor).toContain('open(os.path.join(pasta, nome), "xb")');
  });
});
