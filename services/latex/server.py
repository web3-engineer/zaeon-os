#!/usr/bin/env python3
"""
services/latex/server.py — COMPILA LaTeX EM PDF (Tectonic), isolado.

O site manda o texto do documento (e, se houver, .bib, .sty, imagens) e recebe o PDF ou a lista de erros.
O LaTeX é uma linguagem de programação: o documento da pessoa é tratado como código que não é nosso.

  · sem rede: o TeX Live inteiro está dentro da imagem (/opt/texlive) e o Tectonic roda com `--only-cached`;
  · `--untrusted`: sem comando de sistema (\\write18);
  · o Tectonic ainda deixa o documento ABRIR e ESCREVER arquivo fora da própria pasta, então cada compilação nasce
    como um usuário do sistema só dela (21000 em diante), dona só da própria pasta. O que ela consegue ler fora
    dali é o que qualquer usuário lê numa imagem sem segredo (o TeX Live, /etc): não lê a pasta de outra
    compilação nem o ambiente do serviço, e não escreve em lugar nenhum além da pasta dela;
  · tempo, processador, tamanho de arquivo e número de processos com teto; o grupo inteiro morre no fim;
  · nada do documento vai para o log do serviço: só o tipo da falha e a linha deste arquivo.

Só biblioteca padrão. Como refazer em outro servidor: docs/INFRA_SERVICOS.md.
"""
import base64, binascii, hmac, json, os, re, secrets, shutil, signal, subprocess, sys, threading, time
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer


def _int(nome, padrao, minimo, maximo):
    try:
        return max(minimo, min(maximo, int(os.environ.get(nome, "") or padrao)))
    except ValueError:
        return padrao


PORTA = _int("PORT", 8792, 1, 65535)
TOKEN = os.environ.get("LATEX_TOKEN", "").strip()
SEM_TOKEN = os.environ.get("LATEX_SEM_TOKEN", "") == "1"
TEMPO_S = _int("LATEX_TEMPO_S", 45, 5, 300)
VAGAS = _int("LATEX_VAGAS", 2, 1, 8)
ESPERA_S = _int("LATEX_ESPERA_S", 20, 0, 60)
MAX_PDF = _int("LATEX_MAX_PDF_MB", 20, 1, 100) * 1024 * 1024
TECTONIC = os.environ.get("LATEX_TECTONIC", "tectonic")
PACOTES = os.environ.get("LATEX_PACOTES", "/opt/texlive")
FORMATOS = os.environ.get("LATEX_FORMATOS", "/opt/formatos")       # o formato pronto, gerado no build da imagem
TRABALHO = os.environ.get("LATEX_TRABALHO", "/tmp/latex")
PRIMEIRO_UID = 21000
# O /tmp é um só para todas as compilações. O teto por arquivo não segura um documento que grava MUITOS arquivos,
# então a pasta inteira de cada compilação tem teto: passou, a compilação é interrompida e a pasta some.
MAX_PASTA = _int("LATEX_MAX_PASTA_MB", 128, 32, 1024) * 1024 * 1024
LANCADOR = os.path.join(os.path.dirname(os.path.abspath(__file__)), "lancar.py")
SEM_ISOLAMENTO = os.environ.get("LATEX_SEM_ISOLAMENTO", "") == "1"  # SÓ para teste: nunca no servidor
ISOLADO = hasattr(os, "geteuid") and os.geteuid() == 0 and not SEM_ISOLAMENTO

MAX_PEDIDO = 16 * 1024 * 1024
MAX_TEX = 1_000_000
MAX_ARQUIVOS, MAX_TEXTO_DO_ARQUIVO = 24, 1_000_000
MAX_IMAGENS, MAX_BYTES_DA_IMAGEM = 24, 4 * 1024 * 1024
MAX_LOG = 4000
PRINCIPAL = "documento.tex"
NOME_DE_TEXTO = re.compile(r"^[A-Za-z0-9][A-Za-z0-9_-]{0,60}(\.[A-Za-z0-9_-]{1,20})?\.(tex|bib|sty|cls|bst|bbx|cbx|def|cfg|txt|csv|dat)$")
NOME_DE_IMAGEM = re.compile(r"^[A-Za-z0-9][A-Za-z0-9_-]{0,60}\.(png|jpg|jpeg|pdf)$")
MOTIVOS = {"tex_vazio", "tex_grande", "arquivo_invalido", "imagem_invalida", "arquivos_demais", "nome_repetido"}

VEZ = threading.BoundedSemaphore(VAGAS)
LIVRES, TRAVA = list(range(VAGAS)), threading.Lock()


def magia(ext, b):
    """os bytes são do tipo que a extensão diz? (o nome que veio no pedido não basta)"""
    if ext == "png":
        return b[:8] == b"\x89PNG\r\n\x1a\n"
    if ext in ("jpg", "jpeg"):
        return b[:3] == b"\xff\xd8\xff"
    return b[:5] == b"%PDF-"


def conferir(corpo):
    """valida o pedido campo a campo; devolve (tex, [(nome, bytes)]) ou levanta ValueError com um dos MOTIVOS"""
    if not isinstance(corpo, dict):
        raise ValueError("pedido_invalido")
    tex = corpo.get("tex")
    if not isinstance(tex, str) or not tex.strip():
        raise ValueError("tex_vazio")
    if len(tex) > MAX_TEX or "\x00" in tex:
        raise ValueError("tex_grande")
    arquivos, imagens = corpo.get("arquivos") or [], corpo.get("imagens") or []
    if not isinstance(arquivos, list) or not isinstance(imagens, list) or len(arquivos) > MAX_ARQUIVOS or len(imagens) > MAX_IMAGENS:
        raise ValueError("arquivos_demais")
    gravar, vistos = [], {PRINCIPAL}
    for a in arquivos:
        nome, texto = (a or {}).get("nome") if isinstance(a, dict) else None, (a or {}).get("texto") if isinstance(a, dict) else None
        if not isinstance(nome, str) or not NOME_DE_TEXTO.match(nome) or not isinstance(texto, str) or len(texto) > MAX_TEXTO_DO_ARQUIVO or "\x00" in texto:
            raise ValueError("arquivo_invalido")
        if nome.lower() in vistos:
            raise ValueError("nome_repetido")
        vistos.add(nome.lower())
        gravar.append((nome, texto.encode("utf-8")))
    for i in imagens:
        nome, b64 = (i or {}).get("nome") if isinstance(i, dict) else None, (i or {}).get("base64") if isinstance(i, dict) else None
        if not isinstance(nome, str) or not NOME_DE_IMAGEM.match(nome) or not isinstance(b64, str):
            raise ValueError("imagem_invalida")
        try:
            dados = base64.b64decode(b64, validate=True)
        except (binascii.Error, ValueError):
            raise ValueError("imagem_invalida") from None
        if not dados or len(dados) > MAX_BYTES_DA_IMAGEM or not magia(nome.rsplit(".", 1)[1].lower(), dados):
            raise ValueError("imagem_invalida")
        if nome.lower() in vistos:
            raise ValueError("nome_repetido")
        vistos.add(nome.lower())
        gravar.append((nome, dados))
    return tex, gravar


def tamanho_da_pasta(pasta):
    """bytes gravados na pasta da compilação (sem seguir atalho)"""
    total = 0
    for raiz, _, nomes in os.walk(pasta):
        for n in nomes:
            try:
                total += os.lstat(os.path.join(raiz, n)).st_size
            except OSError:
                pass
    return total


def processos_de(uid):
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


def faxina(uid, pasta):
    """depois de cada compilação: mata o que sobrou daquele usuário e apaga o que ele escreveu"""
    if ISOLADO:
        for pid in processos_de(uid):
            try:
                os.kill(pid, signal.SIGKILL)
            except (ProcessLookupError, PermissionError):
                pass
        try:
            for n in os.listdir("/dev/shm"):        # o único outro lugar em que um usuário comum escreve
                c = os.path.join("/dev/shm", n)
                try:
                    if os.lstat(c).st_uid == uid:
                        shutil.rmtree(c, ignore_errors=True) if os.path.isdir(c) and not os.path.islink(c) else os.unlink(c)
                except OSError:
                    pass
        except OSError:
            pass
    shutil.rmtree(pasta, ignore_errors=True)


TEM_BIBLIOGRAFIA = re.compile(r"\\(bibliography|addbibresource|printbibliography)\b")
ERRO = re.compile(r"^error: (?:([^\s:]+):(\d+): )?(.*)$")
AVISO = re.compile(r"^warning: (?:([^\s:]+):(\d+): )?(.*)$")
FALTOU = re.compile(r"File [`'\"]([^`'\"]{1,80})['\"] not found")
RUIDO = ("Fontconfig error", "halted on potentially-recoverable error", "warnings were issued by the TeX engine",
         "internal consistency problem when checking if", "build may not be reproducible")


def ler_saida(saida, log):
    """do que o Tectonic disse: erros com arquivo e linha, avisos, e o trecho do .log em volta de cada erro"""
    erros, avisos, faltou = [], [], []
    trechos = dict((int(m.group(1)), m.group(2).strip()[:200]) for m in re.finditer(r"^l\.(\d+) (.*)$", log, re.M))
    for linha in saida.splitlines():
        if any(r in linha for r in RUIDO):
            continue
        m = ERRO.match(linha)
        if m:
            texto = re.sub(r"^! ?(LaTeX Error: )?", "", m.group(3)).strip()[:300]
            n = int(m.group(2)) if m.group(2) else None
            if texto and len(erros) < 20:
                erros.append({"arquivo": m.group(1) or None, "linha": n, "texto": texto, "trecho": trechos.get(n) if n else None})
            f = FALTOU.search(m.group(3))
            if f and f.group(1) not in faltou:
                faltou.append(f.group(1))
            continue
        m = AVISO.match(linha)
        if m and m.group(3).strip() and len(avisos) < 10:
            avisos.append({"arquivo": m.group(1) or None, "linha": int(m.group(2)) if m.group(2) else None, "texto": m.group(3).strip()[:300]})
    return erros, avisos, faltou[:10]


def ler_com_teto(caminho, teto, do_fim=False):
    try:
        with open(caminho, "rb") as f:
            if do_fim:
                f.seek(0, os.SEEK_END)
                f.seek(max(0, f.tell() - teto))
            return f.read(teto)
    except OSError:
        return b""


def compilar(tex, arquivos):
    with TRAVA:
        vaga = LIVRES.pop()
    uid = PRIMEIRO_UID + vaga
    pasta = os.path.join(TRABALHO, secrets.token_hex(16))
    inicio = time.monotonic()
    try:
        os.makedirs(os.path.join(pasta, "cache", "Tectonic"), mode=0o700)
        # o formato pronto entra por cópia: a pasta de cache é da compilação, e o original (da imagem) ninguém altera
        if os.path.isdir(FORMATOS):
            shutil.copytree(FORMATOS, os.path.join(pasta, "cache", "Tectonic", "formats"))
        for nome, dados in [(PRINCIPAL, tex.encode("utf-8")), *arquivos]:
            with open(os.path.join(pasta, nome), "xb") as f:
                f.write(dados)
        registro = os.path.join(pasta, ".saida")
        open(registro, "xb").close()
        # só a própria compilação entra na pasta dela: 700 nas pastas, 600 nos arquivos, e tudo passa a ser do usuário dela
        for raiz, pastas, nomes in os.walk(pasta):
            for n in pastas:
                os.chmod(os.path.join(raiz, n), 0o700)
            for n in nomes:
                os.chmod(os.path.join(raiz, n), 0o600)
            if ISOLADO:
                for n in pastas + nomes:
                    os.chown(os.path.join(raiz, n), uid, uid, follow_symlinks=False)
        os.chmod(pasta, 0o700)
        if ISOLADO:
            os.chown(pasta, uid, uid)
        ambiente = {"PATH": "/usr/local/bin:/usr/bin:/bin", "HOME": pasta, "TMPDIR": pasta, "LANG": "C.UTF-8",
                    "XDG_CACHE_HOME": os.path.join(pasta, "cache"), "SOURCE_DATE_EPOCH": "0"}
        estourou = None
        with open(registro, "wb") as saida:
            # Com bibliografia o Tectonic 0.15 não percebe quando o .bbl parou de mudar e repete até 6 vezes: o número
            # de passadas fica fixo (a primeira + 3, o que LaTeX + BibTeX pede). Sem bibliografia ele decide sozinho.
            passadas = ["--reruns", "3"] if TEM_BIBLIOGRAFIA.search(tex) else []
            # A lista de argumentos é fixa (sem shell): do pedido só entram arquivos gravados na pasta, nunca um argumento.
            comando = [TECTONIC, "--untrusted", "--only-cached", "--bundle", PACOTES, "--chatter", "minimal", "--keep-logs", *passadas, PRINCIPAL]
            # Servidor com threads não roda Python entre o fork e o exec: os tetos entram no lancar.py, que vira o Tectonic.
            p = subprocess.Popen([sys.executable, "-I", "-S", LANCADOR, str(TEMPO_S + 5), "1" if ISOLADO else "0", *comando],
                                 cwd=pasta, env=ambiente, stdin=subprocess.DEVNULL, stdout=saida, stderr=subprocess.STDOUT,
                                 start_new_session=True, **({"user": uid, "group": uid, "extra_groups": []} if ISOLADO else {}))
            fim, codigo = time.monotonic() + TEMPO_S, None
            while codigo is None:
                try:
                    codigo = p.wait(timeout=0.5)
                except subprocess.TimeoutExpired:
                    if time.monotonic() >= fim:
                        estourou = "tempo"
                    elif tamanho_da_pasta(pasta) > MAX_PASTA:
                        estourou = "disco"
                    else:
                        continue
                    try:
                        os.killpg(p.pid, signal.SIGKILL)
                    except (ProcessLookupError, PermissionError):
                        pass
                    codigo = p.wait()
        if estourou is None and codigo < 0:
            estourou = "tempo" if -codigo == signal.SIGXCPU else "memoria" if -codigo == signal.SIGKILL else "arquivo" if -codigo == signal.SIGXFSZ else "sinal"
        dito = ler_com_teto(registro, 200_000).decode("utf-8", "replace")
        log = ler_com_teto(os.path.join(pasta, "documento.log"), 400_000, do_fim=True).decode("utf-8", "replace")
        erros, avisos, faltou = ler_saida(dito, log)
        pdf, caminho = None, os.path.join(pasta, "documento.pdf")
        grande = False
        if codigo == 0 and os.path.isfile(caminho) and not os.path.islink(caminho):
            tamanho = os.path.getsize(caminho)
            if tamanho > MAX_PDF:
                grande = True
            elif tamanho > 0:
                dados = ler_com_teto(caminho, MAX_PDF)
                if dados[:5] == b"%PDF-":
                    pdf = base64.b64encode(dados).decode("ascii")
        return {"ok": pdf is not None, "pdf": pdf, "bytes": len(base64.b64decode(pdf)) if pdf else 0, "erros": erros, "avisos": avisos,
                "faltou": faltou, "estourou": estourou, "grande": grande, "log": log[-MAX_LOG:] if pdf is None else "",
                "ms": int((time.monotonic() - inicio) * 1000)}
    finally:
        faxina(uid, pasta)
        with TRAVA:
            LIVRES.append(vaga)


def anotar_falha(e):
    linha, tb = 0, e.__traceback__
    while tb is not None:
        if tb.tb_frame.f_code.co_filename == __file__:
            linha = tb.tb_lineno
        tb = tb.tb_next
    print(json.dumps({"servico": "latex", "falha": type(e).__name__, "linha": linha, "erro_do_sistema": getattr(e, "errno", None)}), file=sys.stderr, flush=True)


def autorizado(cabecalho):
    if TOKEN:
        return hmac.compare_digest((cabecalho or "").encode(), ("Bearer " + TOKEN).encode())
    return SEM_TOKEN  # sem token e sem o opt-in da rede interna: FECHADO


def versao():
    try:
        return subprocess.run([TECTONIC, "--version"], capture_output=True, text=True, timeout=5).stdout.strip().split()[-1]
    except (OSError, subprocess.SubprocessError, IndexError):
        return None


VERSAO = None


class Pedido(BaseHTTPRequestHandler):
    server_version = "latex/1"

    def log_message(self, *_):  # nada do pedido vai para o log: o documento é da pessoa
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
            return self.responder(200, {"ok": bool(VERSAO) and (ISOLADO or SEM_ISOLAMENTO), "tectonic": VERSAO, "isolado": ISOLADO,
                                        "pacotes": os.path.isdir(PACOTES), "formato": os.path.isdir(FORMATOS), "tempoS": TEMPO_S, "vagas": VAGAS})
        self.responder(404, {"erro": "rota"})

    def do_POST(self):
        if self.path != "/compilar":
            return self.responder(404, {"erro": "rota"})
        if not autorizado(self.headers.get("Authorization")):
            return self.responder(401, {"erro": "nao_autorizado"})
        if not (ISOLADO or SEM_ISOLAMENTO):     # sem um usuário por compilação, um documento escreveria na pasta do outro
            return self.responder(503, {"erro": "sem_isolamento"})
        try:
            n = int(self.headers.get("Content-Length") or "0")
        except ValueError:
            n = -1
        if n <= 0 or n > MAX_PEDIDO:
            return self.responder(413, {"erro": "pedido_grande"})
        try:
            tex, arquivos = conferir(json.loads(self.rfile.read(n).decode("utf-8")))
        except (ValueError, UnicodeDecodeError) as e:
            return self.responder(400, {"erro": str(e) if str(e) in MOTIVOS else "pedido_invalido"})
        if not VEZ.acquire(timeout=ESPERA_S):
            return self.responder(429, {"erro": "ocupado"})
        try:
            resultado = compilar(tex, arquivos)
        except Exception as e:  # noqa: BLE001 — o motivo não volta: pode carregar caminho interno
            anotar_falha(e)
            return self.responder(500, {"erro": "falhou"})
        finally:
            VEZ.release()
        self.responder(200, resultado)


def principal():
    global VERSAO
    VERSAO = versao()
    shutil.rmtree(TRABALHO, ignore_errors=True)
    os.makedirs(TRABALHO, mode=0o711, exist_ok=True)     # 711: quem não é dono entra na própria pasta, mas não lista as outras
    os.chmod(TRABALHO, 0o711)
    print(json.dumps({"servico": "latex", "porta": PORTA, "tectonic": VERSAO, "isolado": ISOLADO, "vagas": VAGAS}), flush=True)
    ThreadingHTTPServer(("0.0.0.0", PORTA), Pedido).serve_forever()


if __name__ == "__main__":
    principal()
