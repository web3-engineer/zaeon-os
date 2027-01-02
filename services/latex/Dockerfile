# Compilador de LaTeX da Zaeon (docs/INFRA_SERVICOS.md). Tectonic + o TeX Live inteiro DENTRO da imagem:
# nada é baixado na hora de compilar, e o contêiner roda sem rede de saída.
FROM python:3.13-slim

# Versões e conferências fixas. Para trocar: mudar a versão E o sha256 (o build falha se não baterem).
ARG TECTONIC_VERSAO=0.15.0
ARG TECTONIC_SHA256=dfb82876f2986862996e564fa507a9e576e0c1e3bee63c2c1bd677c2543e6407
# O pacote de arquivos do TeX Live 2022 que o Tectonic 0.15 usa por padrão (relay.fullyjustified.net aponta para cá).
ARG PACOTES_URL=https://data1b.fullyjustified.net/tlextras-2022.0r0.tar
ARG PACOTES_SHA256=425685e124746c15ba9bb8e0596bdaad98fce886afa347fbcf9ec0e9acd7fe79

# Uma camada só: baixa, confere, abre e apaga o que baixou (senão a imagem carregaria os 2,9 GB duas vezes).
RUN set -eu; apt-get update; apt-get install -y --no-install-recommends curl ca-certificates; \
    cd /tmp; \
    curl -fsSL -o t.tgz "https://github.com/tectonic-typesetting/tectonic/releases/download/tectonic%40${TECTONIC_VERSAO}/tectonic-${TECTONIC_VERSAO}-x86_64-unknown-linux-musl.tar.gz"; \
    echo "${TECTONIC_SHA256}  t.tgz" | sha256sum -c -; \
    tar xzf t.tgz tectonic; install -m 0755 tectonic /usr/local/bin/tectonic; rm -f t.tgz tectonic; \
    curl -fsSL -o p.tar "${PACOTES_URL}"; \
    echo "${PACOTES_SHA256}  p.tar" | sha256sum -c -; \
    mkdir -p /opt/texlive; tar xf p.tar -C /opt/texlive; rm -f p.tar; \
    chmod -R a+rX /opt/texlive; \
    apt-get purge -y curl; apt-get autoremove -y; rm -rf /var/lib/apt/lists/*

# O "formato" (o LaTeX já carregado) é gerado uma vez aqui, sem rede de propósito (`--only-cached`): se faltar
# arquivo no pacote, o build falha agora e não na primeira compilação de alguém.
COPY aquecimento.tex /tmp/aq/aquecimento.tex
RUN set -eu; cd /tmp/aq; \
    XDG_CACHE_HOME=/tmp/aq/cache HOME=/tmp/aq tectonic --untrusted --only-cached --bundle /opt/texlive --chatter minimal aquecimento.tex; \
    test -s aquecimento.pdf; \
    mkdir -p /opt/formatos; cp /tmp/aq/cache/Tectonic/formats/* /opt/formatos/; chmod -R a+rX /opt/formatos; ls -la /opt/formatos; \
    rm -rf /tmp/aq

WORKDIR /app
COPY server.py lancar.py ./

# O SERVIDOR roda como root só para dar a cada compilação um usuário do sistema só dela (21000 em diante): o
# Tectonic deixa o documento ESCREVER fora da própria pasta, e é o usuário separado que impede um documento de
# mexer no de outra pessoa. O Tectonic nunca roda como root nem com capacidade (server.py); o compose tira todas
# as capacidades e devolve só as cinco que este serviço usa. A raiz é só de leitura e o que se escreve vai para /tmp.
USER 0
ENV PORT=8792 PYTHONDONTWRITEBYTECODE=1 PYTHONUNBUFFERED=1
EXPOSE 8792
HEALTHCHECK --interval=30s --timeout=5s --retries=3 \
  CMD python -c "import urllib.request,os,sys,json; sys.exit(0 if json.load(urllib.request.urlopen('http://127.0.0.1:'+os.environ.get('PORT','8792')+'/health',timeout=3)).get('ok') else 1)"
CMD ["python", "server.py"]
