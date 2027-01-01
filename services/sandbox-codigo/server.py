#!/usr/bin/env python3
"""
services/sandbox-codigo/server.py — O SANDBOX ONDE A AGENTE RODA PYTHON.

Um pedido, uma rodada: o código vai para uma pasta nova em /tmp, roda num processo filho com teto de
tempo, de CPU, de memória e de tamanho de arquivo, e a pasta some no fim. Uma rodada por vez.

O QUE SEGURA (cada camada vale sozinha):
  · rede: o contêiner vive numa rede `internal` do compose — não sai para a internet;
  · credencial: nenhuma. Sem env_file, sem segredo; o único token é o do próprio serviço;
  · disco: raiz só de leitura, /tmp em memória (tmpfs), usuário sem privilégio, cap_drop ALL;
  · processo: grupo próprio, morto inteiro no fim da rodada (nada sobrevive a ela).

Só biblioteca padrão aqui: o servidor não depende do que o código da pessoa importa.
"""
import base64, hmac, json, os, shutil, signal, subprocess, sys, tempfile, threading, time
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
MEM_MB = _int("SANDBOX_MEM_MB", 2048, 128, 8192)      # memória VIRTUAL do filho; a real é o mem_limit do compose
ARQ_MB = _int("SANDBOX_ARQUIVO_MB", 8, 1, 64)
ESPERA_S = _int("SANDBOX_ESPERA_S", 25, 1, 120)
BASE = os.environ.get("SANDBOX_BASE", "") or tempfile.gettempdir()
MAX_PEDIDO = 1_500_000
MAX_CODIGO = 100_000
MAX_ENTRADA = 400_000
MAX_SAIDA = 20_000
MAX_ARQUIVOS = 8
MAX_FIGURAS = 4
MAX_FIGURA = 1_500_000
FIGURA = (".png", ".jpg", ".jpeg")
PACOTES = ("numpy", "pandas", "matplotlib", "sympy", "scipy")
VEZ = threading.Lock()


def nome_seguro(n):
    """só um nome de arquivo simples; nada de pasta, de ponto na frente ou de nome reservado"""
    return (isinstance(n, str) and 0 < len(n) <= 80 and not n.startswith(".")
            and all(c.isalnum() or c in "._-" for c in n) and n not in ("principal.py",))


def limites():
    """roda no filho, antes do código: os tetos que o sistema cobra sozinho"""
    if resource is None:
        return
    for qual, valor in ((resource.RLIMIT_CPU, TEMPO_S + 2), (resource.RLIMIT_FSIZE, ARQ_MB * 1024 * 1024),
                        (resource.RLIMIT_AS, MEM_MB * 1024 * 1024), (resource.RLIMIT_CORE, 0)):
        try:
            resource.setrlimit(qual, (valor, valor))
        except (ValueError, OSError):
            pass  # o macOS recusa RLIMIT_AS; no contêiner (Linux) todos entram


def ambiente(pasta):
    return {"PATH": os.environ.get("PATH", "/usr/local/bin:/usr/bin:/bin"), "HOME": pasta, "TMPDIR": pasta,
            "LANG": "C.UTF-8", "MPLBACKEND": "Agg", "MPLCONFIGDIR": os.path.join(BASE, "mpl"),
            "OPENBLAS_NUM_THREADS": "1", "OMP_NUM_THREADS": "1", "MKL_NUM_THREADS": "1", "PYTHONDONTWRITEBYTECODE": "1"}


def ler_com_teto(caminho, teto):
    try:
        tamanho = os.path.getsize(caminho)
        with open(caminho, "rb") as f:
            return f.read(teto).decode("utf-8", "replace"), tamanho > teto
    except OSError:
        return "", False


def rodar(codigo, entrada="", arquivos=()):
    pasta = tempfile.mkdtemp(prefix="rodada-", dir=BASE)
    reg = tempfile.mkdtemp(prefix="registro-", dir=BASE)  # saída e erro ficam FORA da pasta do código
    inicio = time.monotonic()
    try:
        with open(os.path.join(pasta, "principal.py"), "w", encoding="utf-8") as f:
            f.write(codigo)
        for a in arquivos:
            with open(os.path.join(pasta, a["nome"]), "w", encoding="utf-8") as f:
                f.write(a["texto"])
        with open(os.path.join(reg, "entrada"), "w", encoding="utf-8") as f:
            f.write(entrada)
        motivo = None
        with open(os.path.join(reg, "entrada"), "rb") as fin, open(os.path.join(reg, "saida"), "wb") as fout, \
                open(os.path.join(reg, "erro"), "wb") as ferr:
            p = subprocess.Popen([sys.executable, "-I", "-X", "utf8", "principal.py"], cwd=pasta, stdin=fin, stdout=fout,
                                 stderr=ferr, env=ambiente(pasta), preexec_fn=limites, start_new_session=True)
            try:
                rc = p.wait(timeout=TEMPO_S)
            except subprocess.TimeoutExpired:
                motivo, rc = "tempo", -9
            finally:
                try:
                    os.killpg(p.pid, signal.SIGKILL)  # o grupo inteiro: filho, neto, o que o código tiver aberto
                except (ProcessLookupError, PermissionError):
                    pass
                p.wait()
        saida, cortou_s = ler_com_teto(os.path.join(reg, "saida"), MAX_SAIDA)
        erro, cortou_e = ler_com_teto(os.path.join(reg, "erro"), MAX_SAIDA)
        erro = erro.replace(pasta + os.sep, "").replace(pasta, ".")  # o caminho interno não interessa a ninguém
        if motivo is None and rc < 0:
            motivo = {signal.SIGXCPU: "tempo", signal.SIGXFSZ: "arquivo", signal.SIGKILL: "memoria"}.get(-rc, "sinal")
        if motivo is None and rc != 0 and "MemoryError" in erro[-400:]:
            motivo = "memoria"
        figuras, outros = [], []
        for n in sorted(os.listdir(pasta)):
            c = os.path.join(pasta, n)
            if n == "principal.py" or n.startswith(".") or not os.path.isfile(c) or os.path.islink(c) or any(a["nome"] == n for a in arquivos):
                continue
            t = os.path.getsize(c)
            if n.lower().endswith(FIGURA) and len(figuras) < MAX_FIGURAS and 0 < t <= MAX_FIGURA:
                with open(c, "rb") as f:
                    figuras.append({"nome": n[:80], "base64": base64.b64encode(f.read()).decode("ascii")})
            elif len(outros) < 20:
                outros.append({"nome": n[:80], "bytes": t})
        return {"ok": rc == 0 and motivo is None, "codigoDeSaida": rc, "saida": saida, "erro": erro, "cortado": cortou_s or cortou_e,
                "estourou": motivo, "ms": int((time.monotonic() - inicio) * 1000), "figuras": figuras, "arquivos": outros}
    finally:
        shutil.rmtree(pasta, ignore_errors=True)
        shutil.rmtree(reg, ignore_errors=True)


def conferir(corpo):
    """devolve (codigo, entrada, arquivos) ou lança ValueError com o motivo"""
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
    return codigo, entrada, [{"nome": a["nome"], "texto": a["texto"]} for a in arquivos]


def autorizado(cabecalho):
    if TOKEN:
        return hmac.compare_digest((cabecalho or "").encode(), ("Bearer " + TOKEN).encode())
    return SEM_TOKEN  # sem token e sem o opt-in da rede interna: FECHADO


class Pedido(BaseHTTPRequestHandler):
    server_version = "sandbox-codigo/1"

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
            return self.responder(200, {"ok": True, "python": sys.version.split()[0], "pacotes": list(PACOTES), "tempoS": TEMPO_S})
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
            codigo, entrada, arquivos = conferir(json.loads(self.rfile.read(n).decode("utf-8")))
        except (ValueError, UnicodeDecodeError) as e:
            motivo = str(e) if str(e) in ("sem_codigo", "codigo_grande", "entrada_invalida", "arquivos_invalidos", "arquivo_invalido", "arquivos_grandes") else "pedido_invalido"
            return self.responder(400, {"erro": motivo})
        if not VEZ.acquire(timeout=ESPERA_S):
            return self.responder(429, {"erro": "ocupado"})
        try:
            resultado = rodar(codigo, entrada, arquivos)
        except Exception:  # noqa: BLE001 — o motivo não volta: pode carregar caminho interno
            return self.responder(500, {"erro": "falhou"})
        finally:
            VEZ.release()
        self.responder(200, resultado)


def aquecer():
    """o 1º `import matplotlib` monta o cache de fontes (segundos): pagar isso no boot, não na 1ª rodada da pessoa"""
    try:
        os.makedirs(os.path.join(BASE, "mpl"), exist_ok=True)
        rodar("try:\n    import matplotlib.pyplot\nexcept Exception:\n    pass\n")
    except Exception:  # noqa: BLE001
        pass


if __name__ == "__main__":
    threading.Thread(target=aquecer, daemon=True).start()
    ThreadingHTTPServer(("0.0.0.0", PORTA), Pedido).serve_forever()
