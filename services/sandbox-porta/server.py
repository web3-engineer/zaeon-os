#!/usr/bin/env python3
"""
services/sandbox-porta/server.py — a porta de MÃO ÚNICA entre o site e o sandbox de código.

POR QUE EXISTE. Rede do Docker não tem mão única: se o `web` e o sandbox dividem uma rede para o web chamar o
sandbox, o código que roda no sandbox também alcança o web (porta 3000, sem passar pelo Caddy). Esta porta fica
no meio, em duas redes internas: numa só com o web e o worker, na outra só com o sandbox. Ela aceita conexão e
repassa os bytes para UM destino fixo (o sandbox). Do lado do sandbox, o único vizinho é ela, e tudo que ela
faz com uma conexão é devolvê-la ao próprio sandbox. O caminho de volta para o site não existe.

  · só biblioteca padrão; nenhuma credencial, nenhum env_file, nenhum volume;
  · o destino vem de PORTA_DESTINO (configuração do operador), nunca da conexão;
  · não lê nem registra o que passa: só repassa. No log, só contadores de falha.
"""
import asyncio, json, os, sys


def _int(nome, padrao, minimo, maximo):
    try:
        return max(minimo, min(maximo, int(os.environ.get(nome, "") or padrao)))
    except ValueError:
        return padrao


PORTA = _int("PORT", 8790, 1, 65535)
DESTINO = os.environ.get("PORTA_DESTINO", "sandbox-codigo:8790").strip()
MAX_CONEXOES = _int("PORTA_MAX_CONEXOES", 32, 1, 512)
PARADA_S = _int("PORTA_PARADA_S", 240, 10, 3600)     # conexão sem um byte por tanto tempo é fechada
ABERTAS, CONTAGEM = set(), {}


def destino():
    host, _, porta = DESTINO.rpartition(":")
    if not host or not porta.isdigit():
        raise SystemExit("PORTA_DESTINO precisa ser host:porta")
    return host, int(porta)


def anotar(tipo):
    CONTAGEM[tipo] = n = CONTAGEM.get(tipo, 0) + 1
    if n == 1 or n % 20 == 0:
        print(json.dumps({"servico": "sandbox-porta", "falha": tipo, "vezes": n}), file=sys.stderr, flush=True)


async def repassar(de, para):
    try:
        while True:
            pedaco = await asyncio.wait_for(de.read(65536), PARADA_S)
            if not pedaco:
                break
            para.write(pedaco)
            await para.drain()
    except (asyncio.TimeoutError, OSError):
        pass
    finally:
        try:
            para.close()
        except OSError:
            pass


async def atender(leitor, escritor):
    tarefa = asyncio.current_task()
    if len(ABERTAS) >= MAX_CONEXOES:
        anotar("lotado")
        escritor.close()
        return
    ABERTAS.add(tarefa)
    try:
        try:
            l2, e2 = await asyncio.wait_for(asyncio.open_connection(*destino()), 5)
        except (asyncio.TimeoutError, OSError):
            anotar("destino_fora_do_ar")
            return
        await asyncio.gather(repassar(leitor, e2), repassar(l2, escritor))
    finally:
        ABERTAS.discard(tarefa)
        try:
            escritor.close()
        except OSError:
            pass


async def principal():
    destino()
    servidor = await asyncio.start_server(atender, "0.0.0.0", PORTA)
    async with servidor:
        await servidor.serve_forever()


if __name__ == "__main__":
    asyncio.run(principal())
