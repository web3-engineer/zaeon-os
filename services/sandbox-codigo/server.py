#!/usr/bin/env python3
"""
services/sandbox-codigo/server.py — O SANDBOX ONDE A AGENTE RODA PYTHON.

Cada rodada é uma CÉLULA num núcleo (um processo Python filho, com pasta própria em /tmp):
  · sem `sessao` no pedido: o núcleo nasce, roda a célula e morre (nada fica);
  · com `sessao`: o núcleo fica vivo entre as rodadas, como um caderno — as variáveis, os imports e os
    arquivos gravados continuam lá até a sessão ficar parada SESSAO_TTL_S, ser reiniciada ou estourar um teto.
Uma célula por vez no serviço inteiro.

UM CADERNO NÃO ENXERGA O OUTRO. O servidor roda como root só para isto: cada núcleo nasce com um usuário do
sistema só dele (UID_BASE + vaga), dono da própria pasta (0700). O código de uma pessoa não lê nem lista a pasta
de outra. Entre duas células o núcleo fica CONGELADO (SIGSTOP): caderno parado não gasta CPU nem fala com ninguém,
e todo processo que a célula deixou para trás é morto. Sem root (máquina de desenvolvimento) não há como separar
os usuários, então o caderno fica DESLIGADO, a não ser com SANDBOX_SEM_ISOLAMENTO=1 (só para teste).

O QUE SEGURA (cada camada vale sozinha):
  · rede: o contêiner só vive em redes `internal` do compose — não sai para a internet. A única coisa de fora
    que ele alcança é o proxy do PyPI (services/pypi-proxy), que só entrega pacote pronto (.whl);
  · credencial: nenhuma. Sem env_file, sem segredo; o único token é o do próprio serviço;
  · disco: raiz só de leitura, /tmp em memória (tmpfs); o código roda sempre como usuário sem privilégio e sem
    nenhuma capacidade (o root do servidor tem só as de trocar de usuário, ser dono de pasta e matar processo);
  · processo: grupo próprio por núcleo, morto inteiro quando a sessão acaba; tetos de tempo, memória e arquivo.

Só biblioteca padrão aqui: o servidor não depende do que o código da pessoa importa.
"""
import base64, hmac, json, os, re, select, shutil, signal, stat, subprocess, sys, tempfile, threading, time
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer

try:
    import resource
except ImportError:  # só fora do Linux/macOS; no contêiner existe
    resource = None


def _int(nome, padrao, minimo, maximo):
    try:
        return max(minimo, min(maximo, int(os.environ.get(nome, "") or padrao)))
    except ValueError:
        return padrao


PORTA = _int("PORT", 8790, 1, 65535)
TOKEN = os.environ.get("SANDBOX_TOKEN", "").strip()
SEM_TOKEN = os.environ.get("SANDBOX_SEM_TOKEN", "") == "1"
TEMPO_S = _int("SANDBOX_TEMPO_S", 20, 1, 120)
# Memória VIRTUAL de cada núcleo (endereços, não uso). O uso de verdade é cobrado pelo mem_limit do contêiner:
# quando ele estoura, quem morre é a célula QUE ESTÁ RODANDO (`vitima`), não o caderno parado de outra pessoa.
MEM_MB = _int("SANDBOX_MEM_MB", 2048, 128, 8192)
ARQ_MB = _int("SANDBOX_ARQUIVO_MB", 8, 1, 64)
ESPERA_S = _int("SANDBOX_ESPERA_S", 25, 1, 120)
SESSOES = _int("SANDBOX_SESSOES", 3, 0, 8)            # 0 = sem caderno: toda rodada nasce e morre
SESSAO_TTL_S = _int("SANDBOX_SESSAO_TTL_S", 600, 30, 3600)
SESSAO_CPU_S = _int("SANDBOX_SESSAO_CPU_S", 600, 30, 7200)
PASTA_MB = _int("SANDBOX_PASTA_MB", 120, 16, 2048)    # tudo que uma sessão pode ter em disco (pacotes incluídos)
UID_BASE = _int("SANDBOX_UID_BASE", 20000, 1000, 60000)
ISOLADO = hasattr(os, "geteuid") and os.geteuid() == 0   # só o root consegue dar um usuário a cada núcleo
SEM_ISOLAMENTO = os.environ.get("SANDBOX_SEM_ISOLAMENTO", "") == "1"
PROCESSOS = _int("SANDBOX_PROCESSOS", 48, 4, 512)      # processos e threads de um núcleo
PYPI = os.environ.get("SANDBOX_PYPI_URL", "").strip().rstrip("/")   # vazio = não instala pacote a pedido
INSTALAR_S = _int("SANDBOX_INSTALAR_S", 90, 10, 300)
MPL_MODELO = os.path.join(os.environ.get("SANDBOX_BASE", "") or tempfile.gettempdir(), "mpl-modelo")
RESTRICOES = os.path.join(os.path.dirname(os.path.abspath(__file__)), "requirements.txt")
BASE = os.environ.get("SANDBOX_BASE", "") or tempfile.gettempdir()
MAX_PEDIDO = 1_500_000
MAX_CODIGO = 100_000
MAX_ENTRADA = 400_000
MAX_SAIDA = 20_000
MAX_ARQUIVOS = 8
MAX_FIGURAS = 4
MAX_FIGURA = 1_500_000
MAX_BAIXAVEIS = 4
MAX_BAIXAVEL = 2_000_000
MAX_PACOTES = 3
FIGURA = (".png", ".jpg", ".jpeg")
BAIXAVEL = (".xlsx", ".docx", ".pptx", ".csv", ".txt", ".json", ".md", ".pdf", ".tex")
PACOTES = ("numpy", "pandas", "matplotlib", "sympy", "scipy", "scikit-learn", "statsmodels", "networkx", "seaborn", "openpyxl", "python-docx")
PACOTE = re.compile(r"^[A-Za-z0-9](?:[A-Za-z0-9._-]{0,62}[A-Za-z0-9])?(?:==[0-9][0-9A-Za-z.]{0,30})?$")
SESSAO = re.compile(r"^[a-f0-9]{16,64}$")
VEZ = threading.Lock()
NUCLEOS = {}            # sessao -> Nucleo (só mexe quem segura a VEZ)
EM_CURSO, TRAVA_EM_CURSO = set(), threading.Lock()   # sessões com pedido esperando ou rodando

# O laço que roda DENTRO do núcleo. Recebe uma célula por linha (JSON) num canal só dele, roda no mesmo espaço
# de nomes e responde o código de saída. A saída e o erro da célula vão para arquivos FORA da pasta do código.
LACO = r'''
import ast, importlib, json, linecache, os, sys, traceback
ent = os.fdopen(int(sys.argv[1]), "r", encoding="utf-8")
sai = os.fdopen(int(sys.argv[2]), "w", encoding="utf-8")
sys.argv = ["celula"]
sys.path.insert(0, os.getcwd())
nomes = {"__name__": "__main__", "__builtins__": __builtins__}
for linha in ent:
    p = json.loads(linha)
    try:                              # filhos que a célula anterior deixou e o servidor matou: recolhe, para não
        while os.waitpid(-1, os.WNOHANG)[0]:   # ficarem ocupando as vagas de processo deste caderno
            pass
    except OSError:
        pass
    for c in p.get("caminhos", []):   # pacotes instalados neste caderno (cada instalação tem a sua pasta)
        if c not in sys.path:
            sys.path.insert(1, c)
    importlib.invalidate_caches()
    try:
        sys.stdout.flush(); sys.stderr.flush()
    except Exception:
        pass
    for caminho, fd, modo in ((p["entrada"], 0, os.O_RDONLY), (p["saida"], 1, os.O_WRONLY | os.O_CREAT | os.O_TRUNC), (p["erro"], 2, os.O_WRONLY | os.O_CREAT | os.O_TRUNC)):
        novo = os.open(caminho, modo, 0o600); os.dup2(novo, fd); os.close(novo)
    sys.stdin = open(0, "r", encoding="utf-8", closefd=False)
    rc = 0
    try:
        codigo = p["codigo"]
        linecache.cache["celula"] = (len(codigo), None, codigo.splitlines(True), "celula")
        arvore = ast.parse(codigo, "celula")
        ultima = arvore.body.pop() if arvore.body and isinstance(arvore.body[-1], ast.Expr) else None
        exec(compile(arvore, "celula", "exec"), nomes)
        if ultima is not None:   # como num caderno: a última expressão da célula aparece sem precisar de print
            valor = eval(compile(ast.Expression(ultima.value), "celula", "eval"), nomes)
            if valor is not None:
                print(repr(valor))
    except SystemExit as e:
        rc = e.code if isinstance(e.code, int) else (0 if e.code is None else 1)
    except BaseException as e:   # o rastro começa na célula: as linhas deste laço não interessam a quem lê
        traceback.print_exception(type(e), e, e.__traceback__.tb_next); rc = 1
    try:
        sys.stdout.flush(); sys.stderr.flush()
    except Exception:
        pass
    sai.write(json.dumps({"rc": rc}) + "\n"); sai.flush()
'''


def nome_seguro(n):
    """só um nome de arquivo simples; nada de pasta nem de ponto na frente"""
    return isinstance(n, str) and 0 < len(n) <= 80 and not n.startswith(".") and all(c.isalnum() or c in "._-" for c in n)


def limites(cpu_s, arquivo_mb=None):
    """devolve a função que roda no filho, antes do código: os tetos que o sistema cobra sozinho"""
    def aplicar():
        os.umask(0o077)
        if resource is None:
            return
        tetos = [(resource.RLIMIT_CPU, cpu_s), (resource.RLIMIT_FSIZE, (arquivo_mb or ARQ_MB) * 1024 * 1024),
                 (resource.RLIMIT_AS, MEM_MB * 1024 * 1024), (resource.RLIMIT_CORE, 0)]
        if ISOLADO and hasattr(resource, "RLIMIT_NPROC"):   # conta por usuário: só faz sentido com um usuário por núcleo
            tetos.append((resource.RLIMIT_NPROC, PROCESSOS))
        for qual, valor in tetos:
            try:
                resource.setrlimit(qual, (valor, valor))
            except (ValueError, OSError):
                pass  # o macOS recusa RLIMIT_AS; no contêiner (Linux) todos entram
    return aplicar


def ambiente(pasta):
    return {"PATH": os.environ.get("PATH", "/usr/local/bin:/usr/bin:/bin"), "HOME": pasta, "TMPDIR": pasta,
            "LANG": "C.UTF-8", "MPLBACKEND": "Agg", "MPLCONFIGDIR": os.path.join(pasta, ".mpl"),
            "OPENBLAS_NUM_THREADS": "1", "OMP_NUM_THREADS": "1", "MKL_NUM_THREADS": "1", "PYTHONDONTWRITEBYTECODE": "1"}


def como(uid):
    """argumentos do Popen para nascer como o usuário do núcleo, sem grupo extra (sem root: como o próprio servidor)"""
    return {"user": uid, "group": uid, "extra_groups": []} if ISOLADO else {}


def dar(caminho, uid, modo):
    """entrega um arquivo ou pasta ao usuário do núcleo, sem seguir atalho"""
    if not os.path.islink(caminho):
        os.chmod(caminho, modo)     # ANTES de entregar: depois o arquivo não é mais do servidor, e mudar o modo seria negado
    if ISOLADO:
        os.chown(caminho, uid, uid, follow_symlinks=False)


def dar_tudo(pasta, uid):
    for raiz, pastas, nomes in os.walk(pasta):
        for n in pastas:
            dar(os.path.join(raiz, n), uid, 0o700)
        for n in nomes:
            dar(os.path.join(raiz, n), uid, 0o600)
    dar(pasta, uid, 0o700)


def processos_de(uid):
    """os processos do usuário do núcleo (só com isolamento: sem ele o usuário é o do próprio servidor)"""
    if not ISOLADO:
        return []
    achados = []
    try:
        for n in os.listdir("/proc"):
            if n.isdigit():
                try:
                    if os.stat("/proc/" + n).st_uid == uid:
                        achados.append(int(n))
                except OSError:
                    pass
    except OSError:
        pass
    return achados


def estado(pid):
    """a letra do estado do processo no Linux (R, S, T, Z…); vazio se ele já sumiu"""
    try:
        with open("/proc/%d/stat" % pid) as f:
            return f.read().rsplit(")", 1)[1].split()[0]
    except (OSError, IndexError):
        return ""


def enterrar(uid, menos=0):
    """recolhe os processos já mortos daquele usuário que ficaram órfãos e vieram parar neste servidor. Sem isto
    cada um segura uma vaga de processo para sempre: uma bomba de fork encheria o contêiner e travaria o caderno."""
    for pid in processos_de(uid):
        if pid != menos and estado(pid) == "Z":
            try:
                os.waitpid(pid, os.WNOHANG)
            except (ChildProcessError, OSError):
                pass    # não é filho deste processo: quem recolhe é o init do contêiner (`init: true` no compose)


def sinalizar(pids, sinal):
    for pid in pids:
        try:
            os.kill(pid, sinal)
        except (ProcessLookupError, PermissionError):
            pass


def escrever_sem_atalho(caminho, texto):
    """grava um arquivo novo; se já houver algo com esse nome (até um atalho), sai antes"""
    try:
        os.unlink(caminho)
    except FileNotFoundError:
        pass
    fd = os.open(caminho, os.O_WRONLY | os.O_CREAT | os.O_EXCL | getattr(os, "O_NOFOLLOW", 0), 0o600)
    with os.fdopen(fd, "w", encoding="utf-8") as f:
        f.write(texto)


def abrir_sem_atalho(caminho):
    return os.fdopen(os.open(caminho, os.O_RDONLY | getattr(os, "O_NOFOLLOW", 0)), "rb")


def ler_com_teto(caminho, teto):
    try:
        with abrir_sem_atalho(caminho) as f:
            return f.read(teto).decode("utf-8", "replace"), os.fstat(f.fileno()).st_size > teto
    except OSError:
        return "", False


def tamanho_da_pasta(pasta):
    total = 0
    for raiz, _, nomes in os.walk(pasta):
        for n in nomes:
            try:
                total += os.lstat(os.path.join(raiz, n)).st_size
            except OSError:
                pass
    return total


def retrato(pasta):
    """nome -> (modificado, tamanho) dos arquivos simples da pasta: é com isto que se sabe o que a célula gravou"""
    r = {}
    for n in os.listdir(pasta):
        c = os.path.join(pasta, n)
        if n.startswith("."):
            continue
        try:
            st = os.lstat(c)
        except OSError:
            continue
        if stat.S_ISREG(st.st_mode):   # só arquivo de verdade: atalho, pasta e canal ficam de fora
            r[n] = (st.st_mtime_ns, st.st_size)
    return r


class Nucleo:
    """um processo Python vivo, com o seu usuário, a sua pasta e o seu canal. Quem cria, usa e mata segura a VEZ."""

    def __init__(self, vaga):
        self.vaga, self.uid = vaga, UID_BASE + vaga
        sinalizar(processos_de(self.uid), signal.SIGKILL)           # nada de um dono anterior desta vaga sobrevive
        enterrar(self.uid)
        self.pasta = tempfile.mkdtemp(prefix="sessao-", dir=BASE)
        self.reg = tempfile.mkdtemp(prefix="registro-", dir=BASE)   # saída e erro ficam FORA da pasta do código
        self.usado, self.caminhos, self.instalacoes, self.resto = time.monotonic(), [], 0, b""
        do_pai_r, do_filho_w = os.pipe()
        do_filho_r, do_pai_w = os.pipe()
        try:
            if os.path.isdir(MPL_MODELO):                           # o cache de fontes já montado no boot
                shutil.copytree(MPL_MODELO, os.path.join(self.pasta, ".mpl"), symlinks=True)
            dar_tudo(self.pasta, self.uid)
            os.chmod(self.reg, 0o711)                               # a pasta do registro é do servidor: o código só recebe os arquivos
            self.p = subprocess.Popen([sys.executable, "-I", "-X", "utf8", "-c", LACO, str(do_filho_r), str(do_filho_w)], cwd=self.pasta,
                                      stdin=subprocess.DEVNULL, stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL, env=ambiente(self.pasta),
                                      pass_fds=(do_filho_r, do_filho_w), preexec_fn=limites(SESSAO_CPU_S), start_new_session=True, **como(self.uid))
        except Exception:
            os.close(do_pai_r); os.close(do_pai_w)
            shutil.rmtree(self.pasta, ignore_errors=True); shutil.rmtree(self.reg, ignore_errors=True)
            raise
        finally:
            os.close(do_filho_r); os.close(do_filho_w)
        self.mandar = os.fdopen(do_pai_w, "w", encoding="utf-8")
        self.ouvir = do_pai_r

    def vitima(self, sim):
        """faltou memória no contêiner: o sistema mata primeiro a célula em andamento (nota alta), não quem está parado"""
        try:
            with open("/proc/%d/oom_score_adj" % self.p.pid, "w") as f:
                f.write("1000" if sim else "0")
        except OSError:
            pass    # fora do Linux, ou o processo já saiu

    def congelar(self, parar):
        """entre duas células o caderno fica parado de verdade: nem CPU, nem rede, nem thread em segundo plano"""
        try:
            os.killpg(self.p.pid, signal.SIGSTOP if parar else signal.SIGCONT)
        except (ProcessLookupError, PermissionError):
            pass

    def limpar_filhos(self):
        """o que a célula deixou rodando morre com ela; só o núcleo continua"""
        for _ in range(40):     # até não sobrar nenhum vivo (os já mortos, à espera do pai, não contam)
            vivos = [pid for pid in processos_de(self.uid) if pid != self.p.pid and estado(pid) not in ("Z", "X", "")]
            if not vivos:
                break
            sinalizar(vivos, signal.SIGKILL)
            time.sleep(0.01)
        enterrar(self.uid, self.p.pid)

    def celula(self, codigo, entrada):
        """roda uma célula; devolve (rc, motivo). motivo != None quer dizer que o núcleo morreu (ou foi morto)."""
        caminhos = {n: os.path.join(self.reg, n) for n in ("entrada", "saida", "erro")}
        escrever_sem_atalho(caminhos["entrada"], entrada)
        escrever_sem_atalho(caminhos["saida"], ""); escrever_sem_atalho(caminhos["erro"], "")
        for c in caminhos.values():
            dar(c, self.uid, 0o600)
        pedido = {"codigo": codigo, "caminhos": self.caminhos, **caminhos}
        self.congelar(False)
        self.vitima(True)
        try:
            self.mandar.write(json.dumps(pedido) + "\n"); self.mandar.flush()
        except (BrokenPipeError, OSError):
            return -1, self.morte()
        fim, conferir_disco = time.monotonic() + TEMPO_S, time.monotonic() + 1.0
        while b"\n" not in self.resto:
            agora = time.monotonic()
            if agora >= fim:
                self.matar()
                return -9, "tempo"
            if agora >= conferir_disco:      # o teto de disco vale DURANTE a célula, não só depois
                if tamanho_da_pasta(self.pasta) > PASTA_MB * 1024 * 1024:
                    self.matar()
                    return -9, "disco"
                conferir_disco = agora + 1.0
            pronto, _, _ = select.select([self.ouvir], [], [], min(fim - agora, 0.5))
            if not pronto:
                continue
            pedaco = os.read(self.ouvir, 4096)
            if not pedaco:          # o canal fechou: o núcleo morreu no meio da célula
                return -1, self.morte()
            self.resto += pedaco
        linha, _, self.resto = self.resto.partition(b"\n")
        self.vitima(False)
        self.congelar(True)
        self.limpar_filhos()
        self.usado = time.monotonic()
        try:
            return int(json.loads(linha.decode("utf-8")).get("rc", 1)), None
        except (ValueError, AttributeError):   # o código escreveu no canal: resposta ilegível, sessão perdida
            self.matar()
            return -1, "sinal"

    def morte(self):
        try:
            self.p.wait(timeout=2)      # o canal fechou: o processo está saindo; o código de saída diz por quê
        except subprocess.TimeoutExpired:
            pass
        self.matar()
        rc = self.p.returncode or 0
        if rc >= 0:
            return "encerrou"       # o próprio código fechou o processo (os._exit, por exemplo)
        return {signal.SIGXCPU: "tempo", signal.SIGXFSZ: "arquivo", signal.SIGKILL: "memoria"}.get(-rc, "sinal")

    def vivo(self):
        return self.p.poll() is None

    def matar(self):
        try:
            os.killpg(self.p.pid, signal.SIGKILL)  # o grupo inteiro: filho, neto, o que o código tiver aberto
        except (ProcessLookupError, PermissionError):
            pass
        sinalizar(processos_de(self.uid), signal.SIGKILL)   # e o que tiver saído do grupo
        try:
            self.p.wait(timeout=5)
        except subprocess.TimeoutExpired:
            pass
        for _ in range(20):     # os filhos do núcleo morto viram órfãos; espera morrerem e recolhe
            enterrar(self.uid)
            if not processos_de(self.uid):
                break
            time.sleep(0.01)

    def apagar(self):
        self.matar()
        for fechar in (self.mandar.close, lambda: os.close(self.ouvir)):
            try:
                fechar()
            except OSError:
                pass
        shutil.rmtree(self.pasta, ignore_errors=True)
        shutil.rmtree(self.reg, ignore_errors=True)


def varrer():
    """tira as sessões mortas e as paradas há mais que o prazo (chamar segurando a VEZ)"""
    agora = time.monotonic()
    for s in [s for s, n in NUCLEOS.items() if not n.vivo() or agora - n.usado > SESSAO_TTL_S]:
        NUCLEOS.pop(s).apagar()


def instalar(nucleo, pacotes):
    """instala pacote PRONTO (.whl) numa pasta nova do caderno, pelo proxy do PyPI. Devolve (instalados, recado_de_erro).
    Cada instalação tem a sua pasta: se falhar no meio, a pasta inteira some e o caderno fica como estava."""
    if not PYPI:
        return [], "pacotes_desligado"
    host = re.sub(r"^https?://", "", PYPI).split("/")[0].split(":")[0]
    nucleo.instalacoes += 1
    raiz = os.path.join(nucleo.pasta, ".pacotes")
    prefixo = os.path.join(raiz, str(nucleo.instalacoes))
    os.makedirs(prefixo, exist_ok=True)
    dar(raiz, nucleo.uid, 0o700); dar(prefixo, nucleo.uid, 0o700)
    # --prefix (e não --target): o que a imagem já tem (numpy, pandas…) NÃO é baixado de novo; o arquivo de
    # restrições segura as versões da imagem, para um pacote novo não trocar o numpy por baixo da sessão.
    # A lista é de argumentos (sem shell), os nomes passaram pela expressão PACOTE e vêm depois de "--":
    # nenhum deles vira opção do pip.
    cmd = [sys.executable, "-I", "-m", "pip", "install", "--quiet", "--no-cache-dir", "--no-input", "--disable-pip-version-check",
           "--only-binary=:all:", "--no-compile", "--no-warn-script-location", "--retries", "1", "--timeout", "15",
           "--prefix", prefixo, "--index-url", PYPI + "/simple", "--trusted-host", host]
    if os.path.isfile(RESTRICOES):
        cmd += ["--constraint", RESTRICOES]
    cmd += ["--", *pacotes]
    erro_em = os.path.join(nucleo.reg, "pip")
    falha = None
    with open(erro_em, "wb") as ferr:
        p = subprocess.Popen(cmd, cwd=nucleo.pasta, stdin=subprocess.DEVNULL, stdout=subprocess.DEVNULL, stderr=ferr, env=ambiente(nucleo.pasta),
                             preexec_fn=limites(INSTALAR_S + 30, PASTA_MB), start_new_session=True, **como(nucleo.uid))
        fim = time.monotonic() + INSTALAR_S
        while p.poll() is None:
            if time.monotonic() >= fim:
                falha = "instalacao_demorou"
            elif tamanho_da_pasta(nucleo.pasta) > PASTA_MB * 1024 * 1024:   # o teto de disco vale durante a instalação
                falha = "instalacao_grande"
            if falha:
                break
            time.sleep(0.5)
        try:
            os.killpg(p.pid, signal.SIGKILL)
        except (ProcessLookupError, PermissionError):
            pass
        p.wait()
    sinalizar([pid for pid in processos_de(nucleo.uid) if pid != nucleo.p.pid], signal.SIGKILL)
    enterrar(nucleo.uid, nucleo.p.pid)
    if falha is None and p.returncode != 0:
        fim_do_erro = ler_com_teto(erro_em, 4000)[0].strip().splitlines()[-3:]
        falha = ("instalacao_falhou: " + " | ".join(fim_do_erro))[:400].replace(nucleo.pasta, ".")
    if falha:
        shutil.rmtree(prefixo, ignore_errors=True)      # nada de instalação pela metade
        return [], falha
    nucleo.caminhos.append(os.path.join(prefixo, "lib", "python%d.%d" % sys.version_info[:2], "site-packages"))
    return list(pacotes), None


def colher(pasta, antes, de_entrada):
    """o que a célula gravou ou mudou: figuras e arquivos para baixar voltam inteiros; o resto, só nome e tamanho"""
    figuras, baixaveis, outros = [], [], []
    for n, marca in sorted(retrato(pasta).items()):
        if antes.get(n) == marca or n in de_entrada:
            continue
        c, t, baixo = os.path.join(pasta, n), marca[1], n.lower()
        if baixo.endswith(FIGURA) and len(figuras) < MAX_FIGURAS and 0 < t <= MAX_FIGURA:
            destino = figuras
        elif baixo.endswith(BAIXAVEL) and len(baixaveis) < MAX_BAIXAVEIS and 0 < t <= MAX_BAIXAVEL:
            destino = baixaveis
        else:
            if len(outros) < 20:
                outros.append({"nome": n[:80], "bytes": t})
            continue
        with abrir_sem_atalho(c) as f:
            destino.append({"nome": n[:80], "base64": base64.b64encode(f.read()).decode("ascii")})
    return figuras, baixaveis, outros


def vaga_livre():
    usadas = {n.vaga for n in NUCLEOS.values()}
    return next(v for v in range(SESSOES) if v not in usadas)


def rodar(codigo, entrada="", arquivos=(), sessao=None, reiniciar=False, pacotes=(), guardar_mpl=False):
    inicio = time.monotonic()
    varrer()
    # sem um usuário por núcleo não há como impedir um caderno de ler o outro: então não há caderno
    guardar = bool(sessao) and SESSOES > 0 and (ISOLADO or SEM_ISOLAMENTO)
    nucleo = NUCLEOS.get(sessao) if guardar else None
    if nucleo is not None and reiniciar:
        NUCLEOS.pop(sessao).apagar()
        nucleo = None
    nova = nucleo is None
    if nova:
        if guardar and len(NUCLEOS) >= SESSOES:      # lotado: sai a que está parada há mais tempo
            NUCLEOS.pop(min(NUCLEOS, key=lambda s: NUCLEOS[s].usado)).apagar()
        nucleo = Nucleo(vaga_livre() if guardar else SESSOES)   # a rodada sem caderno tem a vaga (e o usuário) dela
        if guardar:
            NUCLEOS[sessao] = nucleo
    perdeu = False
    try:
        for a in arquivos:
            c = os.path.join(nucleo.pasta, a["nome"])
            escrever_sem_atalho(c, a["texto"])
            dar(c, nucleo.uid, 0o600)
        instalados, falha_de_pacote = instalar(nucleo, pacotes) if pacotes else ([], None)
        antes = retrato(nucleo.pasta)
        for a in arquivos:
            antes.pop(a["nome"], None)
        rc, motivo = nucleo.celula(codigo, entrada)
        saida, cortou_s = ler_com_teto(os.path.join(nucleo.reg, "saida"), MAX_SAIDA)
        erro, cortou_e = ler_com_teto(os.path.join(nucleo.reg, "erro"), MAX_SAIDA)
        erro = erro.replace(nucleo.pasta + os.sep, "").replace(nucleo.pasta, ".")  # o caminho interno não interessa a ninguém
        if motivo is None and rc != 0 and "MemoryError" in erro[-400:]:
            motivo = "memoria"
        figuras, baixaveis, outros = colher(nucleo.pasta, antes, {a["nome"] for a in arquivos})
        if motivo is None and tamanho_da_pasta(nucleo.pasta) > PASTA_MB * 1024 * 1024:
            motivo = "disco"
        if guardar_mpl and not os.path.isdir(MPL_MODELO) and os.path.isdir(os.path.join(nucleo.pasta, ".mpl")):
            shutil.copytree(os.path.join(nucleo.pasta, ".mpl"), MPL_MODELO, symlinks=True)
        perdeu = motivo is not None or not nucleo.vivo()
        return {"ok": rc == 0 and motivo is None, "codigoDeSaida": rc, "saida": saida, "erro": erro, "cortado": cortou_s or cortou_e,
                "estourou": motivo, "ms": int((time.monotonic() - inicio) * 1000), "figuras": figuras, "baixaveis": baixaveis, "arquivos": outros,
                "instalados": instalados, "falhaDePacote": falha_de_pacote,
                "sessao": {"guarda": guardar, "nova": nova, "perdida": guardar and perdeu}}
    except Exception:
        perdeu = True
        raise
    finally:
        if not guardar:
            nucleo.apagar()
        elif perdeu and NUCLEOS.get(sessao) is nucleo:
            NUCLEOS.pop(sessao).apagar()


def conferir(corpo):
    """devolve os argumentos de `rodar` ou lança ValueError com o motivo"""
    if not isinstance(corpo, dict):
        raise ValueError("pedido_invalido")
    codigo, entrada, arquivos = corpo.get("codigo"), corpo.get("entrada", ""), corpo.get("arquivos", [])
    if not isinstance(codigo, str) or not codigo.strip():
        raise ValueError("sem_codigo")
    if len(codigo) > MAX_CODIGO:
        raise ValueError("codigo_grande")
    if not isinstance(entrada, str) or len(entrada) > MAX_ENTRADA:
        raise ValueError("entrada_invalida")
    if not isinstance(arquivos, list) or len(arquivos) > MAX_ARQUIVOS:
        raise ValueError("arquivos_invalidos")
    total, vistos = 0, set()
    for a in arquivos:
        if not isinstance(a, dict) or not nome_seguro(a.get("nome")) or not isinstance(a.get("texto"), str) or a["nome"] in vistos:
            raise ValueError("arquivo_invalido")
        vistos.add(a["nome"])
        total += len(a["texto"])
    if total > MAX_ENTRADA * 2:
        raise ValueError("arquivos_grandes")
    sessao = corpo.get("sessao")
    if sessao is not None and not (isinstance(sessao, str) and SESSAO.match(sessao)):
        raise ValueError("sessao_invalida")
    pacotes = corpo.get("pacotes", [])
    if not isinstance(pacotes, list) or len(pacotes) > MAX_PACOTES or not all(isinstance(p, str) and PACOTE.match(p) for p in pacotes):
        raise ValueError("pacotes_invalidos")
    return {"codigo": codigo, "entrada": entrada, "arquivos": [{"nome": a["nome"], "texto": a["texto"]} for a in arquivos],
            "sessao": sessao, "reiniciar": corpo.get("reiniciar") is True, "pacotes": pacotes}


MOTIVOS = ("sem_codigo", "codigo_grande", "entrada_invalida", "arquivos_invalidos", "arquivo_invalido", "arquivos_grandes", "sessao_invalida", "pacotes_invalidos")


def anotar_falha(e):
    """a falha do SERVIÇO no log: o tipo do erro e a linha deste arquivo. Nada do pedido nem da mensagem do erro."""
    linha, tb = 0, e.__traceback__
    while tb is not None:
        if tb.tb_frame.f_code.co_filename == __file__:
            linha = tb.tb_lineno
        tb = tb.tb_next
    print(json.dumps({"servico": "sandbox-codigo", "falha": type(e).__name__, "linha": linha, "erro_do_sistema": getattr(e, "errno", None)}), file=sys.stderr, flush=True)


def autorizado(cabecalho):
    if TOKEN:
        return hmac.compare_digest((cabecalho or "").encode(), ("Bearer " + TOKEN).encode())
    return SEM_TOKEN  # sem token e sem o opt-in da rede interna: FECHADO


class Pedido(BaseHTTPRequestHandler):
    server_version = "sandbox-codigo/2"

    def log_message(self, *_):  # nada do pedido vai para o log: o código é da pessoa
        pass

    def responder(self, status, corpo):
        dados = json.dumps(corpo, ensure_ascii=False).encode("utf-8")
        self.send_response(status)
        self.send_header("Content-Type", "application/json; charset=utf-8")
        self.send_header("Content-Length", str(len(dados)))
        self.end_headers()
        self.wfile.write(dados)

    def do_GET(self):
        if self.path == "/health":
            return self.responder(200, {"ok": True, "python": sys.version.split()[0], "pacotes": list(PACOTES), "tempoS": TEMPO_S,
                                        "sessoes": len(NUCLEOS), "maxSessoes": SESSOES if (ISOLADO or SEM_ISOLAMENTO) else 0,
                                        "isolado": ISOLADO, "instalaPacote": bool(PYPI)})
        self.responder(404, {"erro": "rota"})

    def do_POST(self):
        if self.path != "/rodar":
            return self.responder(404, {"erro": "rota"})
        if not autorizado(self.headers.get("Authorization")):
            return self.responder(401, {"erro": "nao_autorizado"})
        try:
            n = int(self.headers.get("Content-Length") or "0")
        except ValueError:
            n = -1
        if n <= 0 or n > MAX_PEDIDO:
            return self.responder(413, {"erro": "pedido_grande"})
        try:
            pedido = conferir(json.loads(self.rfile.read(n).decode("utf-8")))
        except (ValueError, UnicodeDecodeError) as e:
            return self.responder(400, {"erro": str(e) if str(e) in MOTIVOS else "pedido_invalido"})
        # duas células do MESMO caderno ao mesmo tempo rodariam em ordem incerta: a segunda é recusada
        sessao = pedido["sessao"]
        with TRAVA_EM_CURSO:
            if sessao and sessao in EM_CURSO:
                return self.responder(429, {"erro": "ocupado"})
            if sessao:
                EM_CURSO.add(sessao)
        try:
            if not VEZ.acquire(timeout=ESPERA_S):
                return self.responder(429, {"erro": "ocupado"})
            try:
                resultado = rodar(**pedido)
            except Exception as e:  # noqa: BLE001 — o motivo não volta: pode carregar caminho interno
                anotar_falha(e)
                return self.responder(500, {"erro": "falhou"})
            finally:
                VEZ.release()
        finally:
            with TRAVA_EM_CURSO:
                EM_CURSO.discard(sessao)
        self.responder(200, resultado)


def aquecer():
    """o 1º `import matplotlib` monta o cache de fontes (segundos): pagar isso no boot, não na 1ª rodada da pessoa"""
    try:
        with VEZ:
            rodar("try:\n    import matplotlib.pyplot\nexcept Exception:\n    pass\n", guardar_mpl=True)
    except Exception:  # noqa: BLE001
        pass


def vigiar():
    """sessão parada não espera o próximo pedido para sair: some no prazo"""
    while True:
        time.sleep(30)
        if VEZ.acquire(timeout=1):
            try:
                varrer()
            finally:
                VEZ.release()


if __name__ == "__main__":
    threading.Thread(target=aquecer, daemon=True).start()
    threading.Thread(target=vigiar, daemon=True).start()
    ThreadingHTTPServer(("0.0.0.0", PORTA), Pedido).serve_forever()
