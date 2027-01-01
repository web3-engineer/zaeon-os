"""
Zaeon pdf-loader — leitura ESTRUTURADA de PDF (opendataloader-pdf, modo FAST).

POST /extract  → { markdown, paragraphs[], blocks[], ocr? }
GET  /health

Modo FAST do opendataloader para o texto que já está no PDF. Página que é só imagem (PDF escaneado)
passa pelo OCR (ocr.py: PDFium + Tesseract) e entra na mesma resposta. Não loga o conteúdo do PDF.
"""
import glob
import json
import math
import os
import shutil
import signal
import subprocess
import sys
import tempfile
import threading
import urllib.request

from fastapi import FastAPI, HTTPException, Request
from fastapi.concurrency import run_in_threadpool

from ocr import paragrafos_do_texto

BASE_DIR = os.path.dirname(os.path.abspath(__file__))
HYBRID = os.getenv("PDF_LOADER_HYBRID", "0") == "1"
TIMEOUT = int(os.getenv("PDF_LOADER_TIMEOUT", "30"))
MAX_BYTES = int(os.getenv("PDF_LOADER_MAX_MB", "25")) * 1024 * 1024
# OCR: ligado por padrão quando o Tesseract está na imagem. PDF_LOADER_OCR=0 desliga.
OCR = os.getenv("PDF_LOADER_OCR", "1") == "1" and shutil.which("tesseract") is not None
OCR_TIMEOUT = int(os.getenv("PDF_LOADER_OCR_TIMEOUT", "45"))
OCR_MIN_CHARS = 40          # página com menos letras que isto conta como "sem texto"
OCR_ESPERA = 10             # segundos esperando a vez; passou disso, o documento segue sem OCR
# Memória contada: cada leitura sobe uma JVM (até 512 MB de heap) e o OCR sobe quatro Tesseracts.
_VEZ_DE_LER = threading.BoundedSemaphore(2)   # no máximo duas JVMs ao mesmo tempo
_VEZ_DO_OCR = threading.BoundedSemaphore(1)   # um documento em OCR de cada vez

app = FastAPI(title="zaeon-pdf-loader")

# opendataloader type → nosso tipo de bloco
_TYPE_MAP = {
    "heading": "heading", "title": "heading", "doctitle": "heading",
    "paragraph": "paragraph", "text": "paragraph",
    "list": "paragraph", "list item": "paragraph", "listitem": "paragraph",
    "table": "table",
    "image": "figure", "figure": "figure", "picture": "figure",
}


@app.get("/health")
def health():
    return {"ok": True, "mode": "hybrid" if HYBRID else "fast", "ocr": OCR}


@app.post("/extract")
async def extract(request: Request):
    pdf_bytes = await _read_input(request)
    if not pdf_bytes:
        raise HTTPException(status_code=400, detail="PDF ausente (file multipart ou {url}).")
    if len(pdf_bytes) > MAX_BYTES:
        raise HTTPException(status_code=413, detail=f"PDF acima de {MAX_BYTES // (1024*1024)} MB.")
    if pdf_bytes[:5] != b"%PDF-":
        raise HTTPException(status_code=415, detail="Arquivo não é um PDF.")

    # A leitura bloqueia (JVM, Tesseract): fora do laço de eventos, para o /health e os outros pedidos não pararem.
    return await run_in_threadpool(_extrair, pdf_bytes)


def _extrair(pdf_bytes: bytes) -> dict:
    with tempfile.TemporaryDirectory() as d:
        pdf_path = os.path.join(d, "in.pdf")
        out_dir = os.path.join(d, "out")
        os.makedirs(out_dir, exist_ok=True)
        with open(pdf_path, "wb") as f:
            f.write(pdf_bytes)

        falha: HTTPException | None = None
        try:
            with _VEZ_DE_LER:       # cada leitura sobe uma JVM: duas juntas no máximo, para caber na memória
                _run_convert(pdf_path, out_dir)
        except HTTPException as e:
            if not OCR:
                raise
            falha = e   # o leitor de texto não entendeu (ou demorou demais): o OCR ainda pode ler as páginas

        markdown = "" if falha else _read_first(out_dir, "*.md")
        doc = {} if falha else _read_first_json(out_dir)
        paragraphs, blocks = _walk(doc)

        ocr = None
        if OCR:
            total = doc.get("number of pages")
            total = total if isinstance(total, int) and not isinstance(total, bool) and total >= 1 else 0
            com_texto, conferir = _paginas_com_texto(paragraphs, total)
            if conferir:
                textos, faltaram, paginas_do_pdf = _run_ocr(pdf_path, os.path.join(d, "ocr"), com_texto)
                if textos is None:          # a vez não chegou: não leu, e diz até quantas páginas ficaram de fora
                    textos, faltaram = {}, max(1, total - len(com_texto))
                elif falha:
                    # sem o leitor de texto, página que não é imagem ficou sem ler: conta, para ninguém tomar por completo
                    faltaram += max(0, paginas_do_pdf - len(textos))
                if textos or faltaram:
                    markdown, paragraphs, blocks = _juntar_ocr(markdown, paragraphs, blocks, textos)
                    ocr = {"paginas": sorted(textos), "faltaram": faltaram}
        if falha and not paragraphs:
            raise falha

    resposta = {"markdown": markdown, "paragraphs": paragraphs, "blocks": blocks}
    if ocr:
        resposta["ocr"] = ocr
    return resposta


# ── OCR das páginas sem texto ──────────────────────────────────

def _paginas_com_texto(paragraphs: list[dict], total) -> tuple[list[int], bool]:
    """Quais páginas já têm texto, e se vale chamar o OCR (alguma página conhecida ficou sem)."""
    letras: dict[int, int] = {}
    for p in paragraphs:
        n = p.get("page")
        if isinstance(n, int) and not isinstance(n, bool) and n >= 1:
            letras[n] = letras.get(n, 0) + len(p.get("text") or "")
    com_texto = sorted(n for n, c in letras.items() if c >= OCR_MIN_CHARS)
    if isinstance(total, bool) or not isinstance(total, int) or total < 1:
        total = max(letras) if letras else 0
        if total == 0:
            return com_texto, True          # nenhum texto em lugar nenhum: só o OCR sabe quantas páginas há
    return com_texto, len(com_texto) < total


def _run_ocr(pdf_path: str, out_dir: str, com_texto: list[int]) -> tuple[dict[int, list[str]] | None, int, int]:
    """Roda o ocr.py com tempo duro. Devolve {página: parágrafos}, quantas páginas ficaram sem ler e o total de
    páginas do PDF; (None, 0, 0) quando a vez não chegou em OCR_ESPERA segundos."""
    if not _VEZ_DO_OCR.acquire(timeout=OCR_ESPERA):
        return None, 0, 0
    try:
        proc = subprocess.Popen(
            [sys.executable, os.path.join(BASE_DIR, "ocr.py"), pdf_path, out_dir,
             ",".join(str(n) for n in com_texto) or "-"],
            stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL, start_new_session=True,
        )
        try:
            proc.wait(timeout=OCR_TIMEOUT)
        except subprocess.TimeoutExpired:
            try:
                os.killpg(os.getpgid(proc.pid), signal.SIGKILL)
            except Exception:
                pass
            proc.wait()
    finally:
        _VEZ_DO_OCR.release()
    return _colher_ocr(out_dir)


def _colher_ocr(out_dir: str) -> tuple[dict[int, list[str]], int, int]:
    """Lê o que o ocr.py deixou pronto (inclusive quando o tempo acabou no meio). Cada página que era para o OCR
    e não rendeu texto lido conta UMA vez em `faltaram`: acima do teto, não desenhada, Tesseract falhou, ou o
    tempo acabou antes. Página lida que saiu vazia (imagem sem nada escrito) não é falta."""
    try:
        with open(os.path.join(out_dir, "meta.json"), encoding="utf-8") as f:
            meta = json.load(f)
    except Exception:
        return {}, 0, 0
    alvo = [n for n in meta.get("alvo", []) if isinstance(n, int)]
    faltaram = int(meta.get("cortadas") or 0) + int(meta.get("falhas") or 0)
    if not meta.get("terminou", True):
        # o tempo acabou antes de olhar todas: as que nem foram examinadas também ficaram sem ler
        faltaram += max(0, int(meta.get("candidatas") or 0) - int(meta.get("examinadas") or 0))
    textos: dict[int, list[str]] = {}
    for n in alvo:
        caminho = os.path.join(out_dir, f"p{n}.txt")
        if not os.path.exists(caminho):     # o ocr.py só grava o arquivo quando o Tesseract terminou bem
            faltaram += 1
            continue
        with open(caminho, encoding="utf-8", errors="replace") as f:
            ps = paragrafos_do_texto(f.read())
        if ps:
            textos[n] = ps
    return textos, faltaram, int(meta.get("paginas") or 0)


def _markdown_dos_blocos(blocks: list[dict]) -> str:
    """Markdown na ordem dos blocos (título vira #, o resto é o texto do bloco)."""
    partes: list[str] = []
    for b in blocks:
        t = (b.get("text") or "").strip()
        if not t:
            continue
        nivel = b.get("level") if b.get("type") == "heading" else None
        partes.append(("#" * min(6, nivel) + " " + t) if isinstance(nivel, int) and nivel >= 1 else t)
    return "\n\n".join(partes)


def _juntar_ocr(markdown: str, paragraphs: list[dict], blocks: list[dict], textos: dict[int, list[str]]):
    """Encaixa o texto do OCR na ordem das páginas. Bloco de OCR não tem posição (bbox) nem nível.
    O OCR lê a página INTEIRA: o pouco texto que o leitor tinha achado nela sai, para não repetir."""
    if not textos:
        return markdown, paragraphs, blocks
    pagina = lambda x: x.get("page") if isinstance(x.get("page"), int) else 0  # noqa: E731
    tirou = any(pagina(p) in textos for p in paragraphs)
    paragraphs = [p for p in paragraphs if pagina(p) not in textos]
    blocks = [b for b in blocks if not (pagina(b) in textos and b.get("type") in ("heading", "paragraph"))]
    ultima_com_texto = max((pagina(b) for b in blocks), default=0)
    novos_p = [{"page": n, "text": t} for n in sorted(textos) for t in textos[n]]
    novos_b = [{"type": "paragraph", "page": n, "bbox": None, "text": t} for n in sorted(textos) for t in textos[n]]
    paragraphs = sorted([*paragraphs, *novos_p], key=pagina)   # sorted é estável: a ordem dentro da página fica
    blocks = sorted([*blocks, *novos_b], key=pagina)
    for i, p in enumerate(paragraphs):
        p["idx"] = i
    lido = "\n\n".join(t for n in sorted(textos) for t in textos[n])
    if not markdown.strip():
        markdown = lido
    elif tirou or min(textos) < ultima_com_texto:
        # página de OCR no meio do documento: o markdown do leitor não diz onde cada página acaba, então ele é
        # remontado dos blocos, na ordem das páginas (perde o desenho de lista, ganha a ordem certa)
        markdown = _markdown_dos_blocos(blocks)
    else:
        markdown = markdown.rstrip() + "\n\n" + lido
    return markdown, paragraphs, blocks


# ── Entrada: multipart file OU JSON {url} ──────────────────────

async def _read_input(request: Request) -> bytes | None:
    ct = request.headers.get("content-type", "")
    if ct.startswith("multipart/form-data"):
        form = await request.form()
        up = form.get("file")
        if up is None:
            return None
        return await up.read()
    if ct.startswith("application/json"):
        try:
            data = await request.json()
        except Exception:
            return None
        url = (data or {}).get("url")
        if not url or not str(url).lower().startswith(("http://", "https://")):
            return None
        return _download(str(url))
    return None


def _download(url: str) -> bytes | None:
    req = urllib.request.Request(url, headers={"User-Agent": "Zaeon-pdf-loader/1.0"})
    try:
        with urllib.request.urlopen(req, timeout=TIMEOUT) as r:
            return r.read(MAX_BYTES + 1)
    except Exception:
        raise HTTPException(status_code=502, detail="Não consegui baixar o PDF da URL.")


# ── Conversão isolada (timeout duro + mata o grupo se travar) ──

def _run_convert(pdf_path: str, out_dir: str) -> None:
    proc = subprocess.Popen(
        [sys.executable, os.path.join(BASE_DIR, "runner.py"), pdf_path, out_dir],
        stdout=subprocess.PIPE, stderr=subprocess.PIPE, start_new_session=True,
    )
    try:
        _, _err = proc.communicate(timeout=TIMEOUT)
    except subprocess.TimeoutExpired:
        try:
            os.killpg(os.getpgid(proc.pid), signal.SIGKILL)  # mata JVM filha também
        except Exception:
            pass
        proc.wait()
        raise HTTPException(status_code=504, detail="Tempo excedido ao ler o PDF.")
    if proc.returncode != 0:
        raise HTTPException(status_code=422, detail="Não consegui interpretar o PDF.")


def _read_first(out_dir: str, pattern: str) -> str:
    hits = sorted(glob.glob(os.path.join(out_dir, "**", pattern), recursive=True))
    if not hits:
        return ""
    with open(hits[0], encoding="utf-8", errors="replace") as f:
        return f.read()


def _read_first_json(out_dir: str) -> dict:
    hits = sorted(glob.glob(os.path.join(out_dir, "**", "*.json"), recursive=True))
    if not hits:
        return {}
    with open(hits[0], encoding="utf-8", errors="replace") as f:
        return json.load(f)


# ── JSON (kids[] recursivo) → paragraphs + blocks ──────────────

def _walk(doc: dict):
    paragraphs: list[dict] = []
    blocks: list[dict] = []
    counter = {"idx": 0}

    def emit_block(bt, node, text):
        page = node.get("page number")
        bbox = node.get("bounding box")
        block = {"type": bt, "page": page, "bbox": bbox, "text": text}
        if bt == "heading":
            level = _heading_level(node.get("heading level"))
            if level is not None:
                block["level"] = level
        blocks.append(block)

    def rec(node):
        if isinstance(node, list):
            for k in node:
                rec(k)
            return
        if not isinstance(node, dict):
            return
        bt = _TYPE_MAP.get(str(node.get("type", "")).lower())
        content = (node.get("content") or "").strip()
        kids = _filhos(node)

        if bt == "table":
            emit_block("table", node, _flatten(node))
            return  # não desce nas células (evita virar espaguete nos paragraphs)
        if bt == "figure":
            emit_block("figure", node, content)
            return
        if bt in ("heading", "paragraph") and content:
            emit_block(bt, node, content)
            paragraphs.append({"idx": counter["idx"], "page": node.get("page number"), "text": content})
            counter["idx"] += 1
        for k in kids:
            rec(k)

    rec(_filhos(doc))
    return paragraphs, blocks


# Onde o opendataloader guarda os filhos. Lista NÃO usa kids: o nó "list" não tem content e os itens
# ficam em "list items" (cada item com content + kids próprios p/ sublistas). Sem essa chave os itens
# saíam no markdown mas sumiam dos blocks — e o RAG nunca os cortava.
_CHAVES_FILHOS = ("kids", "children", "elements", "list items")


def _filhos(node: dict) -> list:
    out: list = []
    for chave in _CHAVES_FILHOS:
        v = node.get(chave)
        if isinstance(v, list):
            out.extend(v)
    return out


def _heading_level(raw):
    """Nível do título (1 = mais alto) a partir do 'heading level' do opendataloader; None se inválido."""
    if isinstance(raw, bool):
        return None
    if isinstance(raw, str):
        raw = raw.strip()
        if not raw.isdigit():
            return None
        raw = int(raw)
    if isinstance(raw, float) and raw.is_integer():
        raw = int(raw)
    if isinstance(raw, int) and raw >= 1:
        return raw
    return None


def _flatten(node) -> str:
    """Texto do bloco de tabela. O opendataloader grava tabela como rows[] → cells[] → kids[]
    (não kids direto): sem descer por rows/cells a tabela saía VAZIA. Com linhas, devolve
    tabela Markdown (uma linha por row, células separadas por " | ") — o modelo lê as colunas."""
    rows = node.get("rows")
    if isinstance(rows, list) and rows:
        linhas: list[str] = []
        for row in rows:
            cells = row.get("cells") if isinstance(row, dict) else None
            if not isinstance(cells, list):
                continue
            textos = [_texto(c).replace("|", "/") for c in cells]
            if any(textos):
                linhas.append("| " + " | ".join(textos) + " |")
        if linhas:
            return "\n".join(linhas)
    return _texto(node, sep=" | ")


def _texto(node, sep: str = " ") -> str:
    """Junta o `content` de todos os descendentes (kids/children/elements/rows/cells)."""
    out: list[str] = []

    def rec(n):
        if isinstance(n, list):
            for k in n:
                rec(k)
        elif isinstance(n, dict):
            c = (n.get("content") or "").strip()
            if c:
                out.append(c)
            for chave in (*_CHAVES_FILHOS, "rows", "cells"):
                rec(n.get(chave) or [])

    rec(node)
    return sep.join(out)
