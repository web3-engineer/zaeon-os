#!/usr/bin/env python3
"""
services/pypi-proxy/server.py — A ÚNICA PORTA DO SANDBOX PARA FORA: PACOTE PRONTO DO PyPI.

O sandbox de código não tem internet. Quando a agente pede um pacote que não está na imagem, o `pip` de lá fala
com ESTE serviço, que fica numa rede interna só dos dois, e este serviço busca no PyPI. Nada além disso passa:
  · só GET, e só dois formatos de caminho: /simple/<pacote>/ (o índice) e /packages/…/<arquivo>.whl (o pacote);
  · só dois destinos, fixos no código: pypi.org e files.pythonhosted.org. Nada do pedido escolhe o destino;
  · só pacote pronto (.whl): código-fonte que compila na instalação não é entregue;
  · o índice sai com o sha256 de cada arquivo, e o pip confere o que baixou;
  · não segue redirecionamento, tem teto de tamanho por arquivo e de pedidos por minuto;
  · nenhuma credencial: nem token, nem env_file. Nada do pedido vai para o log.

Só biblioteca padrão.
"""
import json, os, re, threading, time, urllib.error, urllib.request
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer


def _int(nome, padrao, minimo, maximo):
    try:
        return max(minimo, min(maximo, int(os.environ.get(nome, "") or padrao)))
    except ValueError:
        return padrao


PORTA = _int("PORT", 8791, 1, 65535)
MAX_MB = _int("PYPI_MAX_MB", 120, 1, 1024)          # teto de um pacote
POR_MINUTO = _int("PYPI_POR_MINUTO", 240, 10, 5000)  # pedidos por minuto, somados
PRAZO_S = _int("PYPI_PRAZO_S", 20, 2, 120)
INDICE, ARQUIVOS = "https://pypi.org", "https://files.pythonhosted.org"
RE_INDICE = re.compile(r"^/simple/([A-Za-z0-9](?:[A-Za-z0-9._-]{0,62}[A-Za-z0-9])?)/?$")
RE_ARQUIVO = re.compile(r"^/packages/(?:[A-Za-z0-9._-]{1,80}/){1,4}[A-Za-z0-9._+-]{1,200}\.whl(?:\.metadata)?$")
TRAVA, JANELA = threading.Lock(), []


class SemRedirecionar(urllib.request.HTTPRedirectHandler):
    def redirect_request(self, *_):
        return None


ABRIR = urllib.request.build_opener(SemRedirecionar).open


def normal(nome):
    """o nome do pacote como o PyPI o escreve (PEP 503)"""
    return re.sub(r"[-_.]+", "-", nome).lower()


def dentro_do_teto():
    agora = time.monotonic()
    with TRAVA:
        while JANELA and agora - JANELA[0] > 60:
            JANELA.pop(0)
        if len(JANELA) >= POR_MINUTO:
            return False
        JANELA.append(agora)
        return True


def indice_so_de_pacote_pronto(bruto):
    """o índice do PyPI (JSON, PEP 691) só com .whl, e com o endereço de cada arquivo apontando para este serviço"""
    j = json.loads(bruto)
    arquivos = []
    for f in j.get("files", []):
        url, nome = f.get("url"), f.get("filename")
        if not (isinstance(url, str) and isinstance(nome, str) and nome.endswith(".whl") and url.startswith(ARQUIVOS + "/packages/")):
            continue
        caminho = url[len(ARQUIVOS):].split("#")[0]
        if not RE_ARQUIVO.match(caminho) or not isinstance(f.get("hashes"), dict) or "sha256" not in f["hashes"]:
            continue
        novo = {"filename": nome, "url": caminho, "hashes": {"sha256": f["hashes"]["sha256"]}}
        for chave in ("requires-python", "yanked", "core-metadata"):
            if chave in f:
                novo[chave] = f[chave]
        arquivos.append(novo)
    return json.dumps({"meta": {"api-version": "1.0"}, "name": j.get("name", ""), "files": arquivos}).encode("utf-8")


class Pedido(BaseHTTPRequestHandler):
    server_version = "pypi-proxy/1"

    def log_message(self, *_):
        pass

    def curto(self, status, texto=""):
        dados = texto.encode("utf-8")
        self.send_response(status)
        self.send_header("Content-Type", "text/plain; charset=utf-8")
        self.send_header("Content-Length", str(len(dados)))
        self.end_headers()
        self.wfile.write(dados)

    def do_GET(self):
        caminho = self.path.split("?")[0].split("#")[0]
        if caminho == "/health":
            return self.curto(200, "ok")
        m = RE_INDICE.match(caminho)
        if not m and not RE_ARQUIVO.match(caminho):
            return self.curto(404, "rota")
        if ".." in caminho or not dentro_do_teto():
            return self.curto(429 if ".." not in caminho else 404, "devagar")
        try:
            if m:
                pedido = urllib.request.Request(f"{INDICE}/simple/{normal(m.group(1))}/", headers={"Accept": "application/vnd.pypi.simple.v1+json", "User-Agent": "pypi-proxy"})
                with ABRIR(pedido, timeout=PRAZO_S) as r:
                    dados = indice_so_de_pacote_pronto(r.read(8_000_000))
                self.send_response(200)
                self.send_header("Content-Type", "application/vnd.pypi.simple.v1+json")
                self.send_header("Content-Length", str(len(dados)))
                self.end_headers()
                return self.wfile.write(dados)
            with ABRIR(urllib.request.Request(ARQUIVOS + caminho, headers={"User-Agent": "pypi-proxy"}), timeout=PRAZO_S) as r:
                tamanho = int(r.headers.get("Content-Length") or "0")
                if tamanho <= 0 or tamanho > MAX_MB * 1024 * 1024:
                    return self.curto(413, "pacote_grande")
                self.send_response(200)
                self.send_header("Content-Type", "application/octet-stream")
                self.send_header("Content-Length", str(tamanho))
                self.end_headers()
                resta = tamanho
                while resta > 0:
                    pedaco = r.read(min(65536, resta))
                    if not pedaco:
                        break
                    self.wfile.write(pedaco)
                    resta -= len(pedaco)
        except urllib.error.HTTPError as e:
            self.curto(404 if e.code in (301, 302, 303, 307, 308, 404) else 502, "nao_encontrado")
        except (OSError, ValueError):
            try:
                self.curto(502, "fora_do_ar")
            except OSError:
                pass


if __name__ == "__main__":
    ThreadingHTTPServer(("0.0.0.0", PORTA), Pedido).serve_forever()
