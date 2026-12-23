"""
Runner isolado: roda o opendataloader-pdf em um PROCESSO separado.

Rodar a conversão como subprocesso (e não in-process) permite um timeout DURO
e matar o grupo de processos (a JVM é filha) se travar — essencial no limite de
RAM da VPS. Uso: python runner.py <pdf_path> <out_dir>
"""
import os
import sys

import opendataloader_pdf


def main() -> int:
    pdf_path, out_dir = sys.argv[1], sys.argv[2]
    hybrid = os.getenv("PDF_LOADER_HYBRID", "0") == "1"

    kwargs = dict(
        input_path=[pdf_path],
        output_dir=out_dir,
        format="json,markdown",
        quiet=True,
        sanitize=True,          # remove texto oculto / prompt-injection (NBR de segurança)
        image_output="off",     # não embute imagens — só precisamos de bbox/tipo dos blocos
    )
    # Hybrid (OCR/SmolVLM/fórmulas) é opcional (PDF_LOADER_HYBRID=1); se falhar por RAM/modelo, cai pro FAST.
    if hybrid:
        try:
            opendataloader_pdf.convert(**{**kwargs, "hybrid": "docling-fast"})
            return 0
        except Exception as e:  # noqa: BLE001 - qualquer falha do OCR cai pro FAST, mas fica no log
            print(f"hybrid falhou, usando FAST: {type(e).__name__}: {e}", file=sys.stderr)

    opendataloader_pdf.convert(**kwargs)
    return 0


if __name__ == "__main__":
    sys.exit(main())
