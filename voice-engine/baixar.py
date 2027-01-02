"""Baixa os modelos de voz listados em modelos.txt (sha256, nome, endereço) e confere cada um.

Uso: python baixar.py <pasta de destino>. Assinatura diferente da esperada = a construção da imagem para.
"""
import hashlib
import os
import sys
import urllib.request

AQUI = os.path.dirname(os.path.abspath(__file__))


def baixar(destino: str) -> None:
    os.makedirs(destino, exist_ok=True)
    with open(os.path.join(AQUI, "modelos.txt"), encoding="utf-8") as lista:
        for linha in lista:
            if not linha.strip():
                continue
            esperado, nome, endereco = linha.split()
            if os.path.basename(nome) != nome or not endereco.startswith("https://"):
                sys.exit(f"{nome}: linha inválida em modelos.txt")
            conta = hashlib.sha256()
            with urllib.request.urlopen(endereco, timeout=180) as origem, open(os.path.join(destino, nome), "wb") as saida:
                for pedaco in iter(lambda: origem.read(1 << 20), b""):
                    conta.update(pedaco)
                    saida.write(pedaco)
            if conta.hexdigest() != esperado:
                sys.exit(f"{nome}: o arquivo baixado não bate com a assinatura esperada")
            print("ok", nome, flush=True)


if __name__ == "__main__":
    baixar(sys.argv[1])
