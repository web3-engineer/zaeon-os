#!/bin/bash
# Libera modelos NOVOS nas chaves virtuais do LiteLLM da Contabo que já usam um modelo de referência.
# Rodar NA CONTABO (usuário zaeon), dentro de /opt/zaeon-models. Nenhuma chave sai da máquina nem é impressa.
#
#   ./liberar-modelos-na-chave.sh qwen3-embed zaeon-embed zaeon-embed-lote
#
# 1º argumento = o modelo de REFERÊNCIA (toda chave que já pode usar ele ganha os outros). Os demais = os modelos a
# liberar. Usado no #499: a chave do app (CONTABO_LLM_KEY da VPS) podia `qwen3-embed` e precisa de `zaeon-embed` e
# `zaeon-embed-lote`. Idempotente (modelo já liberado não duplica). Chave sem lista de modelos (= todos) fica como está.
set -euo pipefail
[ $# -ge 2 ] || { echo "uso: $0 <modelo-referencia> <modelo-novo>..." >&2; exit 2; }
docker exec -i zaeon_litellm python3 - "$@" <<'EOF'
import json, os, sys, urllib.request
ref, novos = sys.argv[1], sys.argv[2:]
master = os.environ.get("LITELLM_MASTER_KEY", "")
if not master:
    sys.exit("LITELLM_MASTER_KEY ausente no container")
def chamar(caminho, corpo=None):
    req = urllib.request.Request("http://localhost:4000" + caminho, data=json.dumps(corpo).encode() if corpo else None,
                                 headers={"Authorization": "Bearer " + master, "Content-Type": "application/json"})
    return json.load(urllib.request.urlopen(req, timeout=30))
pagina, mexidas = 1, 0
while True:
    r = chamar(f"/key/list?return_full_object=true&page={pagina}&size=100")
    for k in r.get("keys", []):
        modelos = k.get("models") or []
        if ref not in modelos:
            continue
        faltam = [m for m in novos if m not in modelos]
        if not faltam:
            print(f"- {k.get('key_alias') or k.get('token', '')[:8]}: já tinha {', '.join(novos)}")
            continue
        chamar("/key/update", {"key": k["token"], "models": modelos + faltam})
        mexidas += 1
        print(f"+ {k.get('key_alias') or k.get('token', '')[:8]}: liberou {', '.join(faltam)}")
    if pagina >= int(r.get("total_pages") or 1):
        break
    pagina += 1
print(f"pronto: {mexidas} chave(s) atualizada(s)")
EOF
