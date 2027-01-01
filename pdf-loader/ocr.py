"""
OCR das páginas que são só imagem (PDF escaneado). Roda em PROCESSO separado, como o runner.py:
o main.py impõe o tempo e mata o grupo inteiro se passar.

Uso: python ocr.py <pdf> <pasta_de_saida> <paginas_com_texto separadas por vírgula, ou "-">

Como funciona: o PDFium (pypdfium2) transforma a página em imagem cinza e o Tesseract lê a imagem.
Só entra página SEM texto e COM imagem grande (página em branco não gasta OCR). Cada página pronta vira
um arquivo p<n>.txt na pasta de saída, então o que terminou antes do tempo acabar é aproveitado.
Nada do conteúdo vai para o log.
"""
import json
import os
import re
import subprocess
import sys
from concurrent.futures import ThreadPoolExecutor

DPI = int(os.getenv("PDF_LOADER_OCR_DPI", "200"))
MAX_PAGINAS = int(os.getenv("PDF_LOADER_OCR_MAX_PAGINAS", "40"))
PROCESSOS = max(1, int(os.getenv("PDF_LOADER_OCR_PROCESSOS", "4")))
IDIOMAS = os.getenv("PDF_LOADER_OCR_IDIOMAS", "por+eng")
MAIOR_LADO = 2600          # teto de pixels do maior lado: página gigante não estoura a memória
AREA_DE_IMAGEM = 0.35      # fração da página coberta por imagem para contar como "escaneada"
TEMPO_POR_PAGINA = 90


def paragrafos_do_texto(texto: str) -> list[str]:
    """Texto cru do Tesseract → parágrafos: linha em branco separa, palavra partida por hífen é colada."""
    saida: list[str] = []
    for bloco in re.split(r"\n\s*\n", texto or ""):
        linhas = [l.strip() for l in bloco.splitlines() if l.strip()]
        if not linhas:
            continue
        junto = linhas[0]
        for l in linhas[1:]:
            if re.search(r"[A-Za-zÀ-ÿ]-$", junto) and re.match(r"[a-zà-ÿ]", l):
                junto = junto[:-1] + l
            else:
                junto = junto + " " + l
        junto = re.sub(r"\s+", " ", junto).strip()
        if len(re.findall(r"[0-9A-Za-zÀ-ÿ]", junto)) < 2:
            continue
        # o Tesseract às vezes abre um bloco novo no meio da palavra partida: cola de volta
        if saida and re.search(r"[A-Za-zÀ-ÿ]-$", saida[-1]) and re.match(r"[a-zà-ÿ]", junto):
            saida[-1] = saida[-1][:-1] + junto
        else:
            saida.append(junto)
    return saida


def _tem_imagem_grande(page, pdfium_c) -> bool:
    """A página é (quase) uma imagem só? Na dúvida responde sim: melhor um OCR a mais que perder a página."""
    try:
        largura, altura = page.get_size()
        area = max(1.0, largura * altura)
        coberta = 0.0
        for obj in page.get_objects(filter=[pdfium_c.FPDF_PAGEOBJ_IMAGE], max_depth=3):
            limites = obj.get_bounds() if hasattr(obj, "get_bounds") else obj.get_pos()
            esq, baixo, dir_, cima = limites
            coberta += max(0.0, dir_ - esq) * max(0.0, cima - baixo)
        return coberta / area >= AREA_DE_IMAGEM
    except Exception:  # noqa: BLE001
        return True


def _gravar_pgm(bitmap, caminho: str) -> None:
    """Imagem cinza em PGM (o Tesseract lê direto): dispensa biblioteca de imagem."""
    largura, altura, passo = bitmap.width, bitmap.height, bitmap.stride
    dados = bytes(bitmap.buffer)
    with open(caminho, "wb") as f:
        f.write(f"P5\n{largura} {altura}\n255\n".encode())
        for y in range(altura):
            f.write(dados[y * passo : y * passo + largura])


def _ler_imagem(caminho: str, destino: str) -> None:
    env = {**os.environ, "OMP_THREAD_LIMIT": "1"}
    try:
        r = subprocess.run(
            ["tesseract", caminho, "stdout", "-l", IDIOMAS, "--psm", "3", "--dpi", str(DPI)],
            stdout=subprocess.PIPE, stderr=subprocess.DEVNULL, timeout=TEMPO_POR_PAGINA, env=env,
        )
        texto = r.stdout.decode("utf-8", "replace") if r.returncode == 0 else None
    except Exception:  # noqa: BLE001
        texto = None
    finally:
        try:
            os.remove(caminho)
        except OSError:
            pass
    if texto is None:
        return          # sem arquivo: o main.py conta esta página como não lida (vazio seria "lida, sem nada escrito")
    with open(destino + ".parcial", "w", encoding="utf-8") as f:
        f.write(texto)
    os.replace(destino + ".parcial", destino)


def main() -> int:
    import pypdfium2 as pdfium
    import pypdfium2.raw as pdfium_c

    pdf_path, out_dir, com_texto_arg = sys.argv[1], sys.argv[2], sys.argv[3]
    com_texto = {int(x) for x in com_texto_arg.split(",") if x.strip().isdigit()}
    os.makedirs(out_dir, exist_ok=True)
    try:
        pdf = pdfium.PdfDocument(pdf_path)
    except Exception:  # noqa: BLE001 - protegido por senha ou quebrado
        return 3
    total = len(pdf)
    candidatas = [n for n in range(1, total + 1) if n not in com_texto]
    alvo: list[int] = []
    cortadas = 0
    falhas = 0          # páginas que não deu para desenhar
    examinadas = 0

    def anotar(terminou: bool) -> None:  # noqa: B023
        # regravado a cada página: se o tempo acabar no meio, o main.py sabe até onde chegou
        with open(os.path.join(out_dir, "meta.parcial"), "w", encoding="utf-8") as f:
            json.dump({"paginas": total, "alvo": alvo, "cortadas": cortadas, "falhas": falhas, "candidatas": len(candidatas),
                       "examinadas": examinadas, "terminou": terminou}, f)
        os.replace(os.path.join(out_dir, "meta.parcial"), os.path.join(out_dir, "meta.json"))

    anotar(False)
    with ThreadPoolExecutor(max_workers=PROCESSOS) as fila:
        for n in candidatas:
            page = pdf[n - 1]
            try:
                if not _tem_imagem_grande(page, pdfium_c):
                    continue
                if len(alvo) >= MAX_PAGINAS:
                    cortadas += 1
                    continue
                largura, altura = page.get_size()
                escala = min(DPI / 72.0, MAIOR_LADO / max(1.0, largura, altura))
                bitmap = page.render(scale=escala, grayscale=True)
                imagem = os.path.join(out_dir, f"p{n}.pgm")
                _gravar_pgm(bitmap, imagem)
                bitmap.close()
                alvo.append(n)
                fila.submit(_ler_imagem, imagem, os.path.join(out_dir, f"p{n}.txt"))
            except Exception:  # noqa: BLE001 - uma página ruim não derruba as outras, mas entra na conta
                falhas += 1
                continue
            finally:
                page.close()
                examinadas += 1
                anotar(False)
    anotar(True)
    return 0


if __name__ == "__main__":
    sys.exit(main())
