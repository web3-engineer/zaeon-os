# Sandbox de código (docs/INFRA_SERVICOS.md): Python que a agente roda, SEM rede de saída e SEM credencial.
# Versões pinadas em requirements.txt: trocar de servidor não muda o que o código da pessoa encontra.
FROM python:3.13-slim

# fontes: sem elas o gráfico sai com quadrados no lugar de acento
RUN apt-get update && apt-get install -y --no-install-recommends fonts-dejavu-core \
    && rm -rf /var/lib/apt/lists/*

WORKDIR /app
COPY requirements.txt ./
RUN pip install --no-cache-dir --only-binary=:all: -r requirements.txt

COPY server.py ./

# usuário sem privilégio e sem casa: a raiz é só de leitura (compose) e tudo que se escreve vai para /tmp (tmpfs)
RUN useradd --uid 10001 --no-create-home --shell /usr/sbin/nologin rodada
USER 10001
ENV PORT=8790 PYTHONDONTWRITEBYTECODE=1 PYTHONUNBUFFERED=1
EXPOSE 8790
HEALTHCHECK --interval=30s --timeout=5s --retries=3 \
  CMD python -c "import urllib.request,os,sys; sys.exit(0 if urllib.request.urlopen('http://127.0.0.1:'+os.environ.get('PORT','8790')+'/health',timeout=3).status==200 else 1)"
CMD ["python", "server.py"]
