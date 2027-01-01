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
  · não lê nem registra o que passa: só repassa. No log, só contadores de falha;
  · conexão que CHEGA pelo lado do sandbox é fechada na hora, antes de ocupar vaga: o código que roda lá não usa
    a porta para chamar o sandbox nem para lotar as conexões do site.
"""
import asyncio, ipaddress, json, os, socket, sys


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


LADO_DO_SANDBOX = None


def lado_do_sandbox():
    """o endereço DESTA máquina na rede do sandbox: é por ele que sai a conexão para o destino (nenhum pacote é
    enviado: conectar um soquete UDP só escolhe a rota). Sem resposta de nome ainda, devolve None e tenta depois."""
    global LADO_DO_SANDBOX
    if LADO_DO_SANDBOX is None:
        try:
            with socket.socket(socket.AF_INET, socket.SOCK_DGRAM) as s:
                s.connect(destino())
                LADO_DO_SANDBOX = s.getsockname()[0]
        except OSError:
            return None
    return LADO_DO_SANDBOX


def veio_do_sandbox(escritor):
    """a conexão entrou pela interface que dá para o sandbox? (a checagem de saúde entra pelo laço local e passa)"""
    chegou = (escritor.get_extra_info("sockname") or ("",))[0]
    try:
        if ipaddress.ip_address(chegou).is_loopback:
            return False
    except ValueError:
        return True
    lado = lado_do_sandbox()
    return lado is None or chegou == lado      # sem saber qual é o lado do sandbox, recusa: falha fechado


OCUPADO = (b'HTTP/1.1 429 Too Many Requests\r\nContent-Type: application/json\r\nContent-Length: 19\r\n'
           b'Connection: close\r\n\r\n{"erro": "ocupado"}')


def anotar(tipo):
    CONTAGEM[tipo] = n = CONTAGEM.get(tipo, 0) + 1
    if n == 1 or n % 20 == 0:
        print(json.dumps({"servico": "sandbox-porta", "falha": tipo, "vezes": n}), file=sys.stderr, flush=True)


async def repassar(de, para):
    """copia um sentido. Quando quem manda termina, fecha só a ESCRITA do outro lado: a resposta que ainda vem
    no sentido contrário continua passando (quem chama pode encerrar o envio e ficar esperando a resposta)."""
    try:
        while True:
            pedaco = await asyncio.wait_for(de.read(65536), PARADA_S)
            if not pedaco:
                break
            para.write(pedaco)
            await para.drain()
        if para.can_write_eof():
            para.write_eof()
    except (asyncio.TimeoutError, OSError):
        para.close()       # erro ou conexão parada demais: derruba este lado; o outro sentido termina em seguida


async def fechar(escritor):
    try:
        escritor.close()
        await escritor.wait_closed()
    except OSError:
        pass


async def atender(leitor, escritor):
    if veio_do_sandbox(escritor):
        anotar("veio_do_sandbox")
        return await fechar(escritor)
    tarefa = asyncio.current_task()
    if len(ABERTAS) >= MAX_CONEXOES:       # mesma resposta que o sandbox dá quando está ocupado
        anotar("lotado")
        try:
            escritor.write(OCUPADO)
            await escritor.drain()
        except OSError:
            pass
        return await fechar(escritor)
    ABERTAS.add(tarefa)
    e2 = None
    try:
        try:
            l2, e2 = await asyncio.wait_for(asyncio.open_connection(*destino()), 5)
        except (asyncio.TimeoutError, OSError):
            anotar("destino_fora_do_ar")
            return
        await asyncio.gather(repassar(leitor, e2), repassar(l2, escritor))
    finally:
        ABERTAS.discard(tarefa)
        if e2 is not None:
            await fechar(e2)
        await fechar(escritor)


async def principal():
    destino()
    servidor = await asyncio.start_server(atender, "0.0.0.0", PORTA)
    async with servidor:
        await servidor.serve_forever()


if __name__ == "__main__":
    asyncio.run(principal())
