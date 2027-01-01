# Porta de mão única entre o site e o sandbox de código (docs/INFRA_SERVICOS.md). Só biblioteca padrão.
FROM python:3.13-slim
WORKDIR /app
COPY server.py ./
# Usuário só pelo número: não precisa existir no sistema.
USER 10003
ENV PORT=8790 PYTHONDONTWRITEBYTECODE=1 PYTHONUNBUFFERED=1
EXPOSE 8790
# A checagem atravessa a porta: só fica saudável se o sandbox responder do outro lado.
HEALTHCHECK --interval=30s --timeout=5s --retries=3 \
  CMD python -c "import urllib.request,os,sys; sys.exit(0 if urllib.request.urlopen('http://127.0.0.1:'+os.environ.get('PORT','8790')+'/health',timeout=3).status==200 else 1)"
CMD ["python", "server.py"]
