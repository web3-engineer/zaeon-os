# Proxy do PyPI para o sandbox de código (docs/INFRA_SERVICOS.md). Só biblioteca padrão: nada a instalar.
FROM python:3.13-slim
WORKDIR /app
COPY server.py ./
# Usuário só pelo número: não precisa existir no sistema, e o nome "proxy" já é de um usuário da imagem base
# (criar outro com esse nome quebrou o deploy de 01/01/2027).
USER 10002
ENV PORT=8791 PYTHONDONTWRITEBYTECODE=1 PYTHONUNBUFFERED=1
EXPOSE 8791
HEALTHCHECK --interval=30s --timeout=5s --retries=3 \
  CMD python -c "import urllib.request,os,sys; sys.exit(0 if urllib.request.urlopen('http://127.0.0.1:'+os.environ.get('PORT','8791')+'/health',timeout=3).status==200 else 1)"
CMD ["python", "server.py"]
