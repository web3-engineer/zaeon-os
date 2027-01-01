# Infraestrutura da Zaeon: serviços, o que cada um exige e como refazer em outro servidor

Este é o documento para abrir no dia da troca de servidor. Ele lista cada serviço que a Zaeon sobe, o que
precisa existir antes, o que guarda dado e como conferir que voltou. Regra da casa: **serviço novo só entra
com a sua linha aqui**.

Documentos vizinhos, que continuam valendo:

- `docs/BETA_DEPLOY.md`: o passo a passo da VPS (subir do zero, DNS, Caddy, segredos).
- `docs/RUNBOOK_MODELOS_CONTABO.md`: os modelos locais (Ollama, embeddings, gateway) na Contabo.
- `docs/VARIAVEIS_DE_AMBIENTE.md`: todas as variáveis, geradas de `.env.example` (`npx tsx scripts/variaveis-doc.ts`).

## 1. Os servidores

| Servidor | Papel | O que roda | Como entra |
|---|---|---|---|
| VPS principal | Produção do site | Tudo de `docker-compose.beta.yml` | Deploy automático a cada fusão na `main` (`.github/workflows/deploy.yml`, por SSH) |
| Contabo | Modelos locais | Projeto Docker `zaeon-models` (`infra/zaeon-models/`) | Só pela rede privada (Tailscale). Servidor dividido com outro produto: nunca rodar comando de Docker global |
| Atlas (MongoDB) | Banco | Dados da aplicação | Serviço gerenciado; não muda na troca de VPS |

A troca da VPS não mexe no banco nem nos modelos: os três são independentes.

## 2. Os serviços da VPS (`docker-compose.beta.yml`)

"Sobe sempre" = entra em todo deploy. "Sob chave" = só sobe quando a variável indicada está ligada.

| Serviço | Contêiner | Para que serve | Sobe | Memória | Guarda dado? |
|---|---|---|---|---|---|
| `web` | `zaeon_web` | O site e as APIs (Next.js) | Sempre | 3 GB | `studio_data`, `anatomia_geometria`, `anexos_cache` |
| `worker` | `zaeon_worker` | Turnos do chat e tarefas na fila (mesma imagem do web) | **Só se já existir**: o deploy recria, não cria (ver "Primeira subida") | 1,5 GB | `anexos_cache` |
| `caddy` | `zaeon_caddy` | Porta de entrada (80/443) e certificados | Sempre | 256 MB | `caddy_data` (certificados), `caddy_config` |
| `redis` | `zaeon_redis` | Filas e cache | Sempre | 1 GB | `redis_data` |
| `colyseus` | `zaeon_colyseus` | Tempo real do ciberespaço | Sempre | 256 MB | Não |
| `searxng` | `zaeon_searxng` | Busca na web | Sempre | 512 MB | Configuração |
| `leitor-proxy` | `zaeon_leitor_proxy` | Única saída para a web a serviço do agente (lista de domínios) | Sempre | 128 MB | Não |
| **`sandbox-codigo`** | `zaeon_sandbox_codigo` | **Onde a agente roda Python** (seção 3) | **Sempre** | 1 GB | Não |
| `agente-navegador` | `zaeon_agente_navegador` | Navegador sem cabeça do agente | Sob chave `AGENTIC_MODE` | 1,5 GB | Não |
| `voice-engine` | `zaeon_voice` | Voz (Kokoro) | Só no deploy completo (`WITH_VOICE=true`); no enxuto fica como estava | 3 GB | `hf_cache` (pesos do modelo) |
| `abnt-service` | `zaeon_abnt` | Formatação ABNT (LibreOffice) | Só no deploy completo | 1,2 GB | Não |
| `pdf-loader` | `zaeon_pdf` | Leitura estruturada de PDF | Só no deploy completo | 896 MB | Não |
| `quality-engine` | `zaeon_quality` | Conferência de qualidade | Só no deploy completo | 512 MB | Não |
| `litellm` + `litellm-db` | `zaeon_litellm`, `zaeon_litellm_db` | Gateway dos modelos (chaves e orçamento) | **Só se já existir**: o deploy recria, não cria | 2 GB + 256 MB | `litellm_pg` |
| `wa-adapter` + `wa-db` | `zaeon_wa_adapter`, `zaeon_wa_db` | Chips de WhatsApp | Sob chave `WHATSAPP_CHIPS` | 512 MB + 256 MB | `wa_db` |
| `research-engine` | `zaeon_research_engine` | Motores Python de pesquisa | Perfil `motores` | 384 MB | Não |

### O que precisa ser levado na troca de VPS

1. **Os volumes que guardam dado**: `caddy_data`, `redis_data`, `studio_data`, `litellm_pg`, `wa_db`. Os outros
   (`hf_cache`, `anatomia_geometria`, `anexos_cache`) são refeitos sozinhos.
2. **O arquivo `.env` da VPS** (mantido à mão, fora do git) e os segredos do GitHub Actions (`VPS_HOST`,
   `VPS_PORT`, chave de SSH). O `.env.secrets` é reescrito a cada deploy, não precisa ser levado.
3. **O DNS** apontando para o IP novo. Só virar `VPS_HOST` depois do servidor novo passar na conferência
   (`docs/BETA_DEPLOY.md`), senão o próximo deploy quebra.

Tudo o mais é reconstruído pelo próprio deploy a partir do repositório.

### Primeira subida num servidor novo (o que o deploy NÃO faz sozinho)

O deploy só **recria** o `worker` e o gateway (`litellm`) quando eles já existem. Num servidor vazio é preciso
criá-los uma vez, à mão, da pasta do repositório na VPS:

```bash
docker compose -f docker-compose.beta.yml --profile gateway up -d litellm-db litellm
```

```bash
docker compose -f docker-compose.beta.yml --profile worker up -d --no-deps worker
```

Depois disso, rodar o deploy de novo (`gh run rerun` do último `deploy.yml`) para o `worker` receber as
variáveis que só o deploy exporta. Nunca recriar o `web` à mão: ele perde as variáveis do deploy e quebra o login.

Os serviços do deploy completo (voz, ABNT, PDF, qualidade) sobem com o deploy manual marcado com `WITH_VOICE=true`.

## 3. Sandbox de código (`services/sandbox-codigo`)

**O que é.** O lugar onde a agente roda Python quando usa a ferramenta `executar_codigo`. Recebe o código por
HTTP, roda num processo filho e devolve o que foi impresso.

**Do que é feito (tudo fixado no repositório).**

| Peça | Versão | Onde está fixada |
|---|---|---|
| Imagem base | `python:3.13-slim` | `services/sandbox-codigo/Dockerfile` |
| numpy | 2.3.5 | `services/sandbox-codigo/requirements.txt` |
| pandas | 2.3.3 | idem |
| matplotlib | 3.10.8 | idem |
| sympy | 1.14.0 | idem |
| scipy | 1.16.3 | idem |
| Fontes | `fonts-dejavu-core` (pacote do Debian) | `Dockerfile` |

As dependências desses pacotes (pillow, fonttools e outras nove) também estão fixadas no mesmo arquivo. A
resolução foi conferida para Python 3.13 em Linux x86_64 (a arquitetura da VPS): todos têm pacote pronto.

O servidor (`server.py`) usa só a biblioteca padrão do Python. Os pacotes acima existem para o código da pessoa.

**O que segura o código que roda ali.**

- **Sem internet.** A única rede do contêiner é `sandbox_interna`, declarada `internal: true`. Nela estão só o
  `web` e o `worker`.
- **Sem credencial.** Não há `env_file`, segredo nem volume da aplicação. As únicas variáveis são as dele.
- **Disco.** Raiz só de leitura; `/tmp` em memória (256 MB); usuário sem privilégio (uid 10001); `cap_drop: ALL`.
- **Limites.** 20 s por rodada, 1 GB de memória, 1,5 CPU, 128 processos, arquivo de até 8 MB, saída de até
  20 mil letras. Uma rodada por vez; a segunda espera até 25 s e depois recebe "ocupado".
- **Limpeza.** Cada rodada ganha uma pasta nova; no fim o grupo de processos é morto e a pasta apagada.

O teste `lib/agent/sandboxCompose.test.ts` lê o compose e falha se alguma dessas garantias sair.

**Variáveis.**

| Variável | Onde | Padrão | Para quê |
|---|---|---|---|
| `SANDBOX_URL` | `web`, `worker` | `http://sandbox-codigo:8790` | Endereço do serviço. Vazia = a agente não roda código e não anuncia que roda |
| `SANDBOX_TOKEN` | os três | vazio | Obrigatório só se o sandbox for para outro servidor |
| `SANDBOX_TEMPO_S` | `sandbox-codigo` | 20 | Teto de tempo da rodada |
| `SANDBOX_SEM_TOKEN` | `sandbox-codigo` | `1` (no compose) | Aceitar pedido sem token. Só é seguro porque a rede é interna |

**Como sobe.** Junto com o site: `sandbox-codigo` está na lista de serviços do deploy. Não há passo manual.

**Como conferir que está de pé** (na VPS):

```bash
docker inspect -f '{{.State.Health.Status}}' zaeon_sandbox_codigo
```

```bash
docker exec zaeon_web node -e "fetch(process.env.SANDBOX_URL+'/rodar',{method:'POST',headers:{'content-type':'application/json'},body:JSON.stringify({codigo:'import numpy;print(numpy.arange(5).sum())'})}).then(r=>r.json()).then(j=>console.log(j.saida,j.ms))"
```

O segundo deve imprimir `10` e o tempo em milissegundos.

**Como conferir que não tem internet:**

```bash
docker exec zaeon_sandbox_codigo python -c "import urllib.request;urllib.request.urlopen('https://example.com',timeout=5)"
```

Deve falhar com erro de rede. Se responder, a rede `sandbox_interna` perdeu o `internal: true`.

**Como desligar numa emergência.** Pôr `SANDBOX_URL=` (vazia) no `.env` da VPS e refazer o deploy, ou pôr
`executar_codigo` em `FERRAMENTAS_DESLIGADAS` (vale no turno seguinte, sem deploy).

**Como mover para outro servidor.** Subir a mesma imagem lá, definir `SANDBOX_TOKEN` nos dois lados e apontar
`SANDBOX_URL` para o endereço novo. Sem o token o cliente se recusa a chamar um endereço de fora.

**Como atualizar um pacote.** Mudar a versão em `requirements.txt` e a tabela acima, no mesmo commit. A imagem
só instala pacote pronto (`--only-binary`), então uma versão sem pacote para Python 3.13 quebra a construção
no deploy, antes de trocar qualquer contêiner: o site segue na versão anterior.

**Figuras.** O PNG que o código grava volta para o `web`, que o guarda no volume `studio_data` (pasta `.studio`,
montada no `web` e no `worker`) e o mostra no fim da resposta. Só o dono abre (`/api/ai/figura/<id>`): o
identificador carrega uma marca feita com `NEXTAUTH_SECRET`. Consequências para a troca de servidor: levar o
volume `studio_data` e **manter o mesmo `NEXTAUTH_SECRET`**, senão as figuras antigas deixam de abrir. Não há
limpeza automática: até 4 figuras de 1,5 MB por turno ficam no volume.

**O que ele não faz ainda.** Não guarda estado entre rodadas (não é um caderno com células) e não instala
pacote a pedido.

## 4. Navegador do agente (`services/agente-navegador`)

**O que é.** Um Chromium sem tela que o agente dirige: abre página (com JavaScript), lê, tira foto e, quando a
pessoa marca "Deixar clicar e digitar nesta tarefa", clica e digita. Hoje quem usa é a tela `/agente`, só para
administradores.

**Do que é feito.** Imagem `services/agente-navegador/Dockerfile` (Node + Chromium do Debian + `puppeteer-core`,
versões fixadas no `package.json` do serviço). Sobe só com `AGENTIC_MODE` ligado (perfil `agente` do compose).

**O que segura.**

- Sem credencial da aplicação, raiz só de leitura, usuário sem privilégio, no máximo 2 sessões ao mesmo tempo.
- Cada sessão nasce vazia (sem cookie nem login) e morre em 2 minutos parada ou 10 no total.
- Só abre domínio da lista (`AGENTE_ALLOW`; `*` = qualquer domínio público). Endereço interno nunca: o IP é
  conferido em toda navegação, inclusive a que um clique provoca.
- **Ler é o padrão.** Sessão de leitura só faz GET e não tem clique nem digitação.
- **Agir é por tarefa.** A sessão aberta para agir também envia formulário (POST). Nunca digita em campo de
  senha, código, cartão nem em formulário de entrar ou criar conta, e não mexe em envio de arquivo.

**Variáveis.**

| Variável | Onde | Padrão | Para quê |
|---|---|---|---|
| `AGENTIC_MODE` | `web` e deploy | desligado no compose, ligado pelo deploy | Liga a tela e sobe o contêiner |
| `AGENTE_URL` | `web` | `http://agente-navegador:8788` | Endereço do serviço |
| `AGENTE_ALLOW` | `web`, `agente-navegador` | lista acadêmica | Domínios que ele pode abrir |
| `AGENTE_ESCRITA` | `agente-navegador`, `web` | `1` | `0` tira o clicar e digitar do ar |
| `AGENTE_TOKEN` | os dois | vazio | Obrigatório se o serviço for para outro servidor |

**Como conferir** (na VPS): `docker exec zaeon_web node -e "fetch(process.env.AGENTE_URL+'/health').then(r=>r.json()).then(console.log)"`
deve mostrar `ok: true` e `escrita: true`.

**Como mover para outro servidor.** Subir a mesma imagem lá, definir `AGENTE_TOKEN` nos dois lados e apontar
`AGENTE_URL`. Sem token o cliente recusa endereço de fora e o serviço recusa todo pedido.

## 5. Registro de instalações

Uma linha por coisa instalada em servidor, com a data, para a troca não depender de memória.

| Data | Servidor | O que | Como refazer |
|---|---|---|---|
| 2027-01-01 | VPS | Serviço `sandbox-codigo` (imagem construída no deploy) | Automático: está no compose e na lista do deploy |
| 2027-01-01 | VPS | `agente-navegador` passa a clicar e digitar (mesma imagem, código novo) | Automático: o deploy reconstrói a imagem quando `AGENTIC_MODE` está ligado |
