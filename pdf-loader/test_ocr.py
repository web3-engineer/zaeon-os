"""Testes das partes puras do OCR (não precisam de Java, PDFium nem Tesseract)."""
import json
import os

from main import _colher_ocr, _juntar_ocr, _paginas_com_texto
from ocr import paragrafos_do_texto


def test_paragrafos_desfazem_hifen_e_juntam_linhas():
    texto = "A fotossín-\ntese acontece\nnos cloroplastos.\n\n\n  \nSegundo parágrafo.\n\n|\n"
    assert paragrafos_do_texto(texto) == ["A fotossíntese acontece nos cloroplastos.", "Segundo parágrafo."]


def test_palavra_partida_entre_dois_blocos_e_colada():
    assert paragrafos_do_texto("ocorre nas mitocôn-\n\ndrias e libera energia.\n\nOutro.") == ["ocorre nas mitocôndrias e libera energia.", "Outro."]


def test_paragrafos_nao_colam_hifen_antes_de_maiuscula():
    assert paragrafos_do_texto("pré-\nHistória") == ["pré- História"]


def test_pagina_com_pouco_texto_pede_ocr():
    ps = [{"page": 1, "text": "x" * 80}, {"page": 2, "text": "ok"}, {"page": 3, "text": "y" * 50}]
    assert _paginas_com_texto(ps, 3) == ([1, 3], True)


def test_documento_com_texto_em_todas_as_paginas_nao_chama_o_ocr():
    ps = [{"page": n, "text": "x" * 60} for n in (1, 2, 3)]
    assert _paginas_com_texto(ps, 3) == ([1, 2, 3], False)
    assert _paginas_com_texto(ps, None) == ([1, 2, 3], False)


def test_sem_texto_nenhum_chama_o_ocr_mesmo_sem_saber_o_total():
    assert _paginas_com_texto([], None) == ([], True)
    assert _paginas_com_texto([], "3") == ([], True)


def test_total_maior_que_as_paginas_com_texto_chama_o_ocr():
    assert _paginas_com_texto([{"page": 1, "text": "x" * 60}], 2) == ([1], True)


def test_juntar_encaixa_o_ocr_na_ordem_das_paginas():
    paragraphs = [{"idx": 0, "page": 1, "text": "um"}, {"idx": 1, "page": 3, "text": "três"}]
    blocks = [{"type": "heading", "page": 1, "bbox": [0, 0, 1, 1], "text": "um", "level": 1},
              {"type": "paragraph", "page": 3, "bbox": [0, 0, 1, 1], "text": "três"}]
    md, ps, bs = _juntar_ocr("# um\n\ntrês\n", paragraphs, blocks, {2: ["dois a", "dois b"]})
    assert [(p["idx"], p["page"], p["text"]) for p in ps] == [(0, 1, "um"), (1, 2, "dois a"), (2, 2, "dois b"), (3, 3, "três")]
    assert [b["page"] for b in bs] == [1, 2, 2, 3]
    assert bs[1] == {"type": "paragraph", "page": 2, "bbox": None, "text": "dois a"}
    assert md == "# um\n\ntrês\n\ndois a\n\ndois b"


def test_juntar_sem_texto_anterior_vira_o_documento():
    md, ps, bs = _juntar_ocr("", [], [], {1: ["só isto"]})
    assert md == "só isto" and len(ps) == 1 and len(bs) == 1


def test_colher_aproveita_o_que_ficou_pronto_e_conta_o_que_faltou(tmp_path):
    d = str(tmp_path)
    with open(os.path.join(d, "meta.json"), "w") as f:
        json.dump({"paginas": 9, "alvo": [1, 2, 3], "cortadas": 4}, f)
    with open(os.path.join(d, "p1.txt"), "w", encoding="utf-8") as f:
        f.write("Primeira página lida.\n")
    with open(os.path.join(d, "p2.txt"), "w", encoding="utf-8") as f:
        f.write("\n \n")          # página lida, mas sem nada escrito
    textos, faltaram = _colher_ocr(d)
    assert textos == {1: ["Primeira página lida."]}
    assert faltaram == 5          # 4 acima do teto + a página 3, que o tempo não deixou terminar


def test_colher_conta_as_paginas_que_o_tempo_nao_deixou_nem_examinar(tmp_path):
    d = str(tmp_path)
    with open(os.path.join(d, "meta.json"), "w") as f:
        json.dump({"paginas": 60, "alvo": [1, 2], "cortadas": 0, "candidatas": 60, "examinadas": 2, "terminou": False}, f)
    with open(os.path.join(d, "p1.txt"), "w", encoding="utf-8") as f:
        f.write("Lida a tempo.\n")
    textos, faltaram = _colher_ocr(d)
    assert textos == {1: ["Lida a tempo."]}
    assert faltaram == 59         # a página 2 ficou no meio + 58 que nem foram olhadas


def test_colher_sem_meta_nao_inventa():
    assert _colher_ocr("/caminho/que/nao/existe") == ({}, 0)
