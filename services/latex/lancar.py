"""
services/latex/lancar.py — O PRIMEIRO PASSO DE CADA COMPILAÇÃO.

O servidor atende pedidos em várias threads. Rodar código Python entre o fork e o exec (o `preexec_fn`) num
processo assim pode travar o filho numa trava herdada de outra thread. Então o servidor só dá a partida neste
arquivo, já como o usuário da compilação, e é AQUI, num processo novo e de uma thread só, que entram os tetos;
depois este processo vira o Tectonic (exec), sem deixar nada para trás.

Uso: lancar.py <segundos de CPU> <1 = com teto de processos> <programa> [argumentos...]
"""
import os, sys

try:
    import resource
except ImportError:  # pragma: no cover - só fora do Linux/macOS
    resource = None

FSIZE = 64 * 1024 * 1024


def main(argv):
    cpu, com_nproc, programa = int(argv[1]), argv[2] == "1", argv[3:]
    os.umask(0o077)
    try:
        with open("/proc/self/oom_score_adj", "w") as f:   # faltou memória: quem morre é a compilação, não o serviço
            f.write("1000")
    except OSError:
        pass
    if resource is not None:
        tetos = [(resource.RLIMIT_CPU, cpu), (resource.RLIMIT_FSIZE, FSIZE), (resource.RLIMIT_CORE, 0)]
        if com_nproc and hasattr(resource, "RLIMIT_NPROC"):
            tetos.append((resource.RLIMIT_NPROC, 32))
        for qual, valor in tetos:
            try:
                resource.setrlimit(qual, (valor, valor))
            except (ValueError, OSError):
                pass
    try:
        os.execvp(programa[0], programa)   # procura no PATH: o servidor passa o nome do programa, não o caminho
    except OSError as e:
        # no formato que o servidor já lê como erro da compilação; sem isto a falha ficaria muda
        print("error: o compilador não pôde ser iniciado (%s)" % type(e).__name__, flush=True)
        sys.exit(127)


if __name__ == "__main__":
    main(sys.argv)
