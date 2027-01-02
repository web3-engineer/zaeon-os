"""Baixa os modelos de voz listados em modelos.txt (sha256, nome, endereço) e confere cada um.

Uso: python baixar.py <pasta de destino>. Assinatura diferente da esperada = a construção da imagem para.
"""
import hashlib
import os
import sys
import time
import urllib.error
import urllib.request

TENTATIVAS = 4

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
            assinatura = _buscar(endereco, os.path.join(destino, nome), nome)
            if assinatura != esperado:
                sys.exit(f"{nome}: o arquivo baixado não bate com a assinatura esperada")
            print("ok", nome, flush=True)


def _buscar(endereco: str, arquivo: str, nome: str, dormir=time.sleep) -> str:
    """Baixa e devolve o sha256. Falha de rede passageira: tenta de novo (5 s, 15 s, 45 s) antes de parar o build.
    Assinatura errada NÃO é refeita aqui: quem chama para na hora."""
    for tentativa in range(1, TENTATIVAS + 1):
        conta = hashlib.sha256()
        try:
            with urllib.request.urlopen(endereco, timeout=180) as origem, open(arquivo, "wb") as saida:
                for pedaco in iter(lambda: origem.read(1 << 20), b""):
                    conta.update(pedaco)
                    saida.write(pedaco)
            return conta.hexdigest()
        except (urllib.error.URLError, OSError) as e:
            if tentativa == TENTATIVAS:
                sys.exit(f"{nome}: não baixou depois de {TENTATIVAS} tentativas ({type(e).__name__})")
            print(f"{nome}: tentativa {tentativa} falhou ({type(e).__name__}); tentando de novo", flush=True)
            dormir(5 * 3 ** (tentativa - 1))
    raise AssertionError("inalcançável")


if __name__ == "__main__":
    baixar(sys.argv[1])
