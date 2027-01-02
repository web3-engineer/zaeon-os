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
| **`sandbox-codigo`** | `zaeon_sandbox_codigo` | **Onde a agente roda Python** (seção 3) | **Sempre** | 3 GB | Não (os cadernos vivem na memória) |
| **`sandbox-porta`** | `zaeon_sandbox_porta` | **Porta de mão única: o site chama o sandbox, o sandbox não alcança o site** (seção 3) | **Sempre** | 64 MB | Não |
| **`pypi-proxy`** | `zaeon_pypi_proxy` | **Única porta do sandbox para fora: pacote pronto do PyPI** (seção 3) | **Sempre** | 128 MB | Não |
| `agente-navegador` | `zaeon_agente_navegador` | Navegador sem cabeça do agente | Sob chave `AGENTIC_MODE` | 1,5 GB | Não |
| **`voice-engine`** | `zaeon_voice` | **Voz da Zaeon: Kokoro em ONNX, modelos dentro da imagem** (seção 7) | **Sempre** | 3 GB, 4 processadores | Não |
| `abnt-service` | `zaeon_abnt` | Formatação ABNT (LibreOffice) | Só no deploy completo | 1,2 GB | Não |
| **`pdf-loader`** | `zaeon_pdf` | **Leitura estruturada de PDF e OCR de PDF escaneado** (seção 5) | **Sempre** | 2 GB | Não |
| **`latex`** | `zaeon_latex` | **Compilador de LaTeX: Tectonic com o TeX Live 2022 inteiro na imagem** (seção 6) | **Sempre** | 1 GB | Não |
| **`latex-porta`** | `zaeon_latex_porta` | **Porta de mão única até o compilador de LaTeX** (seção 6) | **Sempre** | 64 MB | Não |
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
HTTP, roda num processo filho e devolve o que foi impresso, as figuras e os arquivos gravados.

**Do que é feito (tudo fixado no repositório).**

| Peça | Versão | Onde está fixada |
|---|---|---|
| Imagem base | `python:3.13-slim` | `services/sandbox-codigo/Dockerfile` |
| numpy | 2.3.5 | `services/sandbox-codigo/requirements.txt` |
| pandas | 2.3.3 | idem |
| matplotlib | 3.10.8 | idem |
| seaborn | 0.13.2 | idem |
| sympy | 1.14.0 | idem |
| scipy | 1.16.3 | idem |
| scikit-learn | 1.10.0 | idem |
| statsmodels | 0.15.0 | idem |
| networkx | 3.7 | idem |
| openpyxl (planilha .xlsx) | 3.1.5 | idem |
| python-docx (Word .docx) | 1.2.0 | idem |
| Fontes | `fonts-dejavu-core` (pacote do Debian) | `Dockerfile` |

As 22 dependências indiretas desses pacotes (pillow, lxml, joblib e as demais) também estão fixadas no mesmo
arquivo. A resolução foi conferida para Python 3.13 em Linux x86_64 (a arquitetura da VPS): todos têm pacote pronto.

O servidor (`server.py`) usa só a biblioteca padrão do Python. Os pacotes acima existem para o código da pessoa.

**Caderno (estado entre rodadas).** Cada pessoa tem um caderno: um processo Python que continua vivo entre as
rodadas, com as variáveis, os imports e os arquivos que o código gravou. O nome do caderno é uma marca feita com
`NEXTAUTH_SECRET` a partir do id da pessoa; o sandbox não sabe de quem é.

- **Um caderno não enxerga o outro.** Cada um roda com um usuário do sistema só dele (20000, 20001, 20002; a
  rodada sem caderno usa o 20003) e é dono da própria pasta, fechada para os demais. Por isso o servidor do
  sandbox roda como root, com só cinco capacidades (trocar de usuário e de grupo, ser dono de pasta, ler as pastas
  dos cadernos, matar processo). O código da pessoa nunca roda como root e não tem capacidade nenhuma.
- **Caderno parado fica congelado.** Entre duas rodadas o processo é parado pelo sistema: não gasta CPU, não fala
  com a rede e thread deixada em segundo plano não anda. O que a rodada deixou rodando é morto no fim dela.
- Até 3 cadernos ao mesmo tempo (`SANDBOX_SESSOES`). Chegando o quarto, sai o que está parado há mais tempo.
- Um caderno parado 10 minutos é apagado (`SANDBOX_SESSAO_TTL_S`). Também acaba em laço infinito, estouro de
  memória, 10 minutos de CPU somados ou 120 MB em disco (conferido durante a rodada e durante a instalação de
  pacote, não só no fim). A rodada seguinte começa do zero e a agente é avisada.
- Duas rodadas do mesmo caderno ao mesmo tempo: a segunda é recusada ("ocupado"), para não rodar fora de ordem.
- Sem root (máquina de desenvolvimento) não há como separar os usuários, então o caderno fica desligado. Os
  testes ligam com `SANDBOX_SEM_ISOLAMENTO=1`, que **não deve ser posta no servidor**.
- Os cadernos vivem em `/tmp`, que é memória. **Reiniciar o contêiner ou fazer deploy apaga todos.** Nada a levar
  na troca de servidor.
- Uma rodada sem dono (sem pessoa logada) não tem caderno: nasce e morre.

**Pacote a pedido (`services/pypi-proxy`).** Quando o código precisa de um pacote que a imagem não tem, a agente
pede até 3 por rodada. O `pip` do sandbox só fala com o `pypi-proxy`, numa rede interna só dos dois
(`sandbox_pacotes`). O proxy é um arquivo Python sem dependências que:

- só aceita GET, em dois caminhos: o índice de um pacote e um arquivo `.whl`;
- só busca em `pypi.org` e `files.pythonhosted.org`, fixos no código;
- só entrega pacote pronto (`.whl`). Pacote que precisaria compilar não instala;
- devolve o sha256 de cada arquivo, que o `pip` confere;
- tem teto de 120 MB por pacote (`PYPI_MAX_MB`) e de 120 pedidos por minuto, e não segue redirecionamento;
- registra as falhas só como contador (`docker logs zaeon_pypi_proxy`): quantas e de que tipo, nunca o pacote.

O pacote fica instalado só no caderno daquela pessoa e some com ele. Cada instalação vai para uma pasta própria:
se falhar no meio, a pasta some e o caderno fica como estava. As versões da imagem ficam travadas
(`--constraint requirements.txt`): um pacote novo não troca o numpy por baixo. O que se pede com frequência deve
entrar em `requirements.txt`, para já vir na imagem.

**Risco conhecido e como fechar.** Por esse caminho o código do sandbox consegue fazer um pedido a `pypi.org`
com um nome de pacote qualquer, e um nome pode carregar um pedaço de texto. O sandbox não tem credencial nem dado
da casa; o que poderia sair é o que a própria pessoa colou na conversa, e só até os registros de acesso do PyPI.
Para fechar de vez, pôr em `PYPI_PERMITIDOS` (no `.env` da VPS) a lista dos pacotes aceitos: o proxy passa a
recusar qualquer outro nome. Vazia, como está por padrão, aceita qualquer pacote.

**Arquivos para baixar.** O que o código grava com extensão `.xlsx`, `.docx`, `.pptx`, `.pdf`, `.csv`, `.txt`,
`.md`, `.json` ou `.tex` (até 4 por rodada, 2 MB cada) volta para o `web`, que confere os bytes, guarda no volume
`studio_data` e põe um botão de baixar no fim da resposta. Só o dono baixa (`/api/ai/arquivo/<id>`), sempre como
anexo e sem cache no navegador. Vale o mesmo das figuras: levar `studio_data` e manter o `NEXTAUTH_SECRET`.
Figura e arquivo gerados ficam 30 dias; o `web` apaga os mais velhos sozinho (no máximo uma vez por hora) e, se
o total passar de 2 GB, apaga os mais antigos primeiro.

**O que segura o código que roda ali.**

- **Sem internet e sem alcançar o site.** As duas redes do contêiner são `internal: true` e em cada uma ele
  tem um único vizinho: a `sandbox-porta` na `sandbox_interna` e o `pypi-proxy` na `sandbox_pacotes`. O `web`
  e o `worker` ficam em outra rede (`sandbox_porta`) e chamam o sandbox pela porta, que só repassa a conexão
  para o sandbox. Rede do Docker não tem mão única; enquanto o site e o sandbox dividiam uma rede, o código
  alcançava o site pela porta 3000 (achado na prova em produção de 01/01/2027, corrigido com a porta).
  A porta fecha na hora a conexão que chega pelo lado do sandbox: o código de lá não a usa para chamar o
  sandbox nem para lotar as conexões do site. Lotada (32 conexões), responde "ocupado".
- **Sem credencial.** Não há `env_file`, segredo nem volume da aplicação. As únicas variáveis são as dele.
- **Disco.** Raiz só de leitura; `/tmp` em memória (512 MB). O código roda como usuário comum (20000 em diante).
- **Limites.** 20 s por rodada, 3 GB de memória no contêiner, 1,5 CPU, 48 processos por caderno, arquivo de até
  8 MB, saída de até 20 mil letras. Uma rodada por vez; a segunda espera até 25 s e depois recebe "ocupado".
- **Memória.** Se o contêiner ficar sem memória, o sistema mata a rodada em andamento, não o caderno parado de
  outra pessoa (o servidor marca a rodada como a primeira a sair).
- **Processos órfãos.** O contêiner roda com um init mínimo (`init: true`) e o servidor recolhe os processos
  mortos de cada caderno. Sem isso, uma bomba de processos deixava restos que esgotavam o limite do contêiner:
  foi o que travou o sandbox em produção em 01/01/2027 (conserto na hora: `docker restart zaeon_sandbox_codigo`).
- **Falhas do serviço** saem em `docker logs zaeon_sandbox_codigo` como tipo do erro e número da linha, sem nada
  do pedido.
- **Limpeza.** Rodada sem caderno: pasta nova, grupo de processos morto e pasta apagada no fim. Caderno: o
  mesmo, quando ele acaba.

Os testes `lib/agent/sandboxCompose.test.ts` (lê o compose e os dois serviços) e
`lib/agent/sandboxServidor.test.ts` (sobe o servidor e roda código nele) falham se alguma dessas garantias sair.

**Variáveis.**

| Variável | Onde | Padrão | Para quê |
|---|---|---|---|
| `SANDBOX_URL` | `web`, `worker` | `http://sandbox-porta:8790` | Endereço do serviço. Vazia = a agente não roda código e não anuncia que roda |
| `SANDBOX_TOKEN` | os três | vazio | Obrigatório só se o sandbox for para outro servidor |
| `SANDBOX_TEMPO_S` | `sandbox-codigo` | 20 | Teto de tempo da rodada |
| `SANDBOX_SEM_TOKEN` | `sandbox-codigo` | `1` (no compose) | Aceitar pedido sem token. Só é seguro porque a rede é interna |
| `SANDBOX_SESSOES` | `sandbox-codigo` | 3 | Cadernos ao mesmo tempo. `0` desliga o caderno |
| `SANDBOX_SESSAO_TTL_S` | `sandbox-codigo` | 600 | Segundos parado até o caderno ser apagado |
| `SANDBOX_PYPI_URL` | `sandbox-codigo` | `http://pypi-proxy:8791` | Endereço do proxy. Definida vazia = não instala pacote a pedido |
| `PYPI_MAX_MB` | `pypi-proxy` | 120 | Maior pacote que o proxy entrega |
| `PYPI_PERMITIDOS` | `pypi-proxy` | vazio | Lista dos únicos pacotes aceitos. Vazio = qualquer um |

**Como sobe.** Junto com o site: `sandbox-codigo` e `pypi-proxy` estão na lista de serviços do deploy. Não há
passo manual.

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

Deve falhar com erro de rede. Se responder, uma das duas redes do sandbox perdeu o `internal: true`.

**Como conferir o caderno e o pacote a pedido** (na VPS; a segunda linha deve imprimir `42`, a terceira uma tabela):

```bash
docker exec zaeon_web node -e "const r=(b)=>fetch(process.env.SANDBOX_URL+'/rodar',{method:'POST',headers:{'content-type':'application/json'},body:JSON.stringify(b)}).then(r=>r.json());const s='c0ffee'.repeat(4);r({codigo:'x=41',sessao:s}).then(()=>r({codigo:'x+1',sessao:s})).then(j=>{console.log(j.saida);return r({codigo:'import tabulate;print(tabulate.tabulate([[1,2]]))',sessao:s,pacotes:['tabulate'],reiniciar:false})}).then(j=>console.log(j.saida,j.falhaDePacote))"
```

**Como conferir que um caderno não lê o outro** (na VPS; deve imprimir `PermissionError` para a pasta alheia):

```bash
docker exec zaeon_web node -e "const r=(b)=>fetch(process.env.SANDBOX_URL+'/rodar',{method:'POST',headers:{'content-type':'application/json'},body:JSON.stringify(b)}).then(r=>r.json());r({codigo:'x=1',sessao:'a'.repeat(32)}).then(()=>r({codigo:'import os,glob\nfor d in glob.glob(\'/tmp/sessao-*\'):\n    try: print(len(os.listdir(d)))\n    except Exception as e: print(type(e).__name__)',sessao:'b'.repeat(32)})).then(j=>console.log(j.saida))"
```

**Como desligar só o pacote a pedido.** Pôr `SANDBOX_PYPI_URL=` (vazia) no `.env` da VPS e refazer o deploy.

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

**Prova em produção (01/01/2027, depois do deploy).** Rodada de dentro do `zaeon_web`: o caderno guardou a
variável entre duas rodadas; o outro caderno recebeu `PermissionError` ao listar a pasta do primeiro e não viu
a variável; `tabulate` foi instalado a pedido, ficou no caderno e não apareceu no outro; pacote inexistente
devolveu o recado do pip sem derrubar a rodada; planilha `.xlsx` e gráfico voltaram como arquivo e figura;
`https://example.com` ficou bloqueado; a bomba de processos parou em 47 três vezes seguidas e o contêiner
terminou com 52 tarefas de 256.

**O que ele não faz ainda.** O caderno é um por pessoa, não um por conversa. Pacote que precisa compilar não
instala. Não lê os arquivos que a pessoa anexou na conversa (o dado entra colado).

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

## 5. Leitor de PDF e OCR (`pdf-loader`)

**O que faz.** Recebe um PDF do site (`PDF_LOADER_URL`, rota `POST /extract`) e devolve o texto em ordem de leitura, com títulos, tabelas e a página de cada parágrafo. Página que é só imagem (PDF escaneado, foto de documento) passa pelo OCR e entra na mesma resposta. Todos os caminhos do produto que leem PDF usam este serviço (anexo do chat, base de turma, leitor da pesquisa, vídeo do documento), então todos ganham o OCR sem mudança.

**Como o OCR funciona (`pdf-loader/ocr.py`).**

1. O leitor de texto (opendataloader-pdf, modo FAST) roda primeiro. Se toda página tem texto, o OCR nem é chamado.
2. Para cada página sem texto, o PDFium confere se ela é uma imagem grande (35% da página ou mais). Página em branco não gasta OCR.
3. A página vira imagem cinza a 200 pontos por polegada e o Tesseract lê, em português e inglês, até quatro páginas ao mesmo tempo.
4. O texto entra na ordem das páginas, inclusive no markdown. O OCR lê a página inteira, então o pouco texto que o leitor tinha achado nela sai para não repetir. Bloco de OCR não tem posição na página (sem destaque no leitor).

**Limites, todos por variável do serviço.**

| Variável | Padrão | O que é |
|---|---|---|
| `PDF_LOADER_OCR` | `1` | `0` desliga o OCR (o serviço volta a devolver só o texto que já está no PDF) |
| `PDF_LOADER_OCR_MAX_PAGINAS` | `40` | Páginas lidas por OCR num documento; o resto é contado em `faltaram` |
| `PDF_LOADER_OCR_TIMEOUT` | `45` | Segundos para o OCR do documento; o que ficou pronto até ali é aproveitado |
| `PDF_LOADER_OCR_PROCESSOS` | `4` | Páginas lidas ao mesmo tempo |
| `PDF_LOADER_OCR_DPI` | `200` | Resolução da imagem da página |
| `PDF_LOADER_OCR_IDIOMAS` | `por+eng` | Idiomas do Tesseract; outro idioma pede o pacote `tesseract-ocr-<código>` no Dockerfile |

Memória contada: no máximo duas leituras de texto ao mesmo tempo (cada uma sobe uma JVM) e um documento em OCR de cada vez; o seguinte espera 10 segundos e, se a vez não chegar, segue sem OCR e avisa até quantas páginas ficaram de fora. O pior caso é 30 s de leitura + 10 s de espera + 45 s de OCR, e o site espera até 90 segundos (`TEMPO_DO_LOADER_MS` em `lib/scholar/pdf.ts`). A resposta traz `ocr: { paginas, faltaram }` só quando houve OCR; `faltaram` conta cada página que era para o OCR e não foi lida (teto, tempo, falha ao desenhar ou do Tesseract). Se o leitor de texto falhar ou estourar o tempo, o OCR ainda tenta, e as páginas que não são imagem entram em `faltaram`. A base de turma devolve `paginasSemLer` quando o documento entra incompleto (fica no registro do servidor; ainda não aparece na tela).

**O que está instalado na imagem (`pdf-loader/Dockerfile`, `requirements.txt`).**

| Peça | Versão | De onde | Licença |
|---|---|---|---|
| opendataloader-pdf | 2.7.0 | PyPI | Apache 2.0 |
| pypdfium2 (PDFium) | 5.16.1 | PyPI | Apache 2.0 / BSD |
| Tesseract | 5.3.0 | Debian 12 (`tesseract-ocr`) | Apache 2.0 |
| Dados de idioma | 4.1.0 | Debian 12 (`tesseract-ocr-por`, `tesseract-ocr-eng`) | Apache 2.0 |
| Java | 17 | Debian 12 (`openjdk-17-jre-headless`) | GPL com exceção de classpath (só roda, não é embutido) |

Nada é baixado em tempo de execução: modelos e dados de idioma vão dentro da imagem (713 MB). O contêiner tem 2 GB e 4 processadores.

**Medido na VPS (01/01/2027, contêiner descartável com 4 processadores e 2 GB, sem rede).**

- 12 páginas escaneadas: 4,0 s, todas lidas, com a palavra partida por hífen colada. Numa das rodadas um acento foi perdido ("página" saiu "pagina").
- 60 páginas escaneadas: 40 lidas e 20 contadas em `faltaram` (o teto), em cerca de 10 s sozinho.
- Documento misto (texto, imagem, texto, em branco, imagem com uma legenda de texto): 4,5 s; só as páginas de imagem foram ao OCR, o markdown saiu na ordem das páginas e a legenda não se repetiu.
- PDF só de texto: 1,8 s, OCR não chamado. Arquivo quebrado: erro 422 em 0,7 s.
- Com o tempo do OCR baixado para 3 s: a resposta veio com as 8 páginas que ficaram prontas e as outras 52 contadas em `faltaram`.
- Oito pedidos ao mesmo tempo (dois de 60 páginas, um de 12, um misto e quatro de texto): todos responderam em 24 s no total, os de texto em 2 a 4 s; pico de 530 MB no contêiner, nenhuma morte por memória.
- Nada do conteúdo do PDF aparece no log; nenhum processo morto ficou pendurado.

As páginas do teste eram limpas (texto transformado em imagem). Escaneado de verdade, torto ou com ruído, é mais lento e erra mais; por isso o tempo e o teto de páginas.

**O que o OCR não faz.** Não lê manuscrito, não reconstrói tabela nem fórmula (sai como texto corrido) e não diz onde na página cada trecho está. O texto de OCR pode ter erro de leitura e hoje a resposta da agente não avisa a pessoa disso.

**Como conferir.**

```bash
docker exec zaeon_pdf python -c "import urllib.request; print(urllib.request.urlopen('http://127.0.0.1:8005/health').read().decode())"
```

Deve mostrar `"ocr": true`. Se mostrar `false`, o Tesseract não está na imagem ou `PDF_LOADER_OCR=0`.

**Na troca de servidor.** Nada a levar: a imagem é construída no deploy e o serviço não guarda dados.

## 6. Compilador de LaTeX (`services/latex`)

Gera o PDF de um documento LaTeX. Três entradas usam o mesmo serviço: a ferramenta `compilar_latex` da agente (o PDF sai como botão de baixar na resposta), o botão **Gerar o PDF** na Bancada (Conferência de LaTeX, com o PDF visível na tela) e **Baixar em PDF** nos ajustes da conversa. O cliente é `lib/docs/latexServico.ts`; a rota é `POST /api/docs/latex/pdf` (só com sessão, 8 compilações por minuto por pessoa).

**Como funciona (`services/latex/server.py`, só biblioteca padrão do Python).**

1. O site manda o texto (e, se houver, a bibliografia, que entra como `referencias.bib`) para `latex-porta`, a mesma porta de mão única do sandbox, apontada para `latex:8792`.
2. O serviço cria uma pasta só daquela compilação em `/tmp/latex`, com nome sorteado, e roda o Tectonic como um usuário do sistema só dela (21000 + a vaga).
3. Volta o PDF, ou os erros com a linha e o trecho, os arquivos que faltaram e, se for o caso, o motivo da interrupção (tempo, memória, arquivo grande).
4. No fim a pasta é apagada e o que sobrou daquele usuário é morto.

O servidor atende em várias threads, então não roda Python entre o fork e o exec: ele dá a partida em `lancar.py`, já como o usuário da compilação, e é esse processo novo que aplica os tetos (CPU, tamanho de arquivo, número de processos) e vira o Tectonic.

O TeX Live 2022 inteiro (134.979 arquivos, 2,9 GB) está dentro da imagem. Nada é baixado na hora de compilar e não existe "pacote fora do cache". O motor é o XeTeX: acento direto e `fontspec` funcionam.

**Isolamento.** LaTeX é linguagem de programação, então o documento é tratado como código que não é nosso.

- Sem rede de saída: a única rede do contêiner é interna (`latex_interna`) e o único vizinho é a porta. O web e o worker não dividem rede com ele.
- Sem comando de sistema (`--untrusted`): `\write18` fica desligado, e por isso `minted` não funciona (use `listings`).
- Sem credencial, `env_file`, volume ou porta pública. Raiz só de leitura; `/tmp` em memória, de root e fechado (0755).
- Um usuário do sistema por compilação. Isso existe porque o Tectonic deixa o documento abrir e escrever arquivo fora da própria pasta. Provado: o documento não escreve fora da pasta dele, não lê a pasta de outra compilação e não lê o ambiente do serviço.
- O que o documento consegue ler fora da pasta é o que qualquer usuário lê na imagem: o TeX Live, `/etc`, o código deste serviço. Não há segredo ali. **Não coloque segredo nem volume neste contêiner.**
- O servidor roda como root só com cinco capacidades (`SETUID`, `SETGID`, `CHOWN`, `DAC_OVERRIDE`, `KILL`), para criar esses usuários e limpar depois. Sem root ele recusa compilar (`sem_isolamento`), a não ser com `LATEX_SEM_ISOLAMENTO=1`, que é só para teste e não vai no servidor.
- Nada do documento vai para o log: só a linha de partida e, em falha do serviço, o tipo do erro e a linha do arquivo.

**Variáveis.**

| Variável | Padrão | O que faz |
|---|---|---|
| `LATEX_URL` | `http://latex-porta:8790` (no compose) | Endereço do serviço para o web e o worker. Vazio desliga: a ferramenta some do cardápio e os botões avisam. |
| `LATEX_TOKEN` | vazio | Opcional. Só quando o compilador roda em outro servidor. Fora da rede interna, sem token ou sem `https` o site nem chama. |
| `LATEX_TEMPO_S` | `45` | Teto de tempo de uma compilação. |
| `LATEX_VAGAS` | `2` | Quantos documentos compilam ao mesmo tempo. O seguinte espera até 20 s e depois recebe "ocupado". |

Limites fixos no código: documento até 1 milhão de letras, 24 arquivos de texto e 24 imagens (PNG, JPEG ou PDF, 4 MB cada, conferidos pelos bytes), PDF até 20 MB, 128 MB gravados por compilação (a pasta inteira; passou, a compilação é interrompida). As três entradas do site mandam só o texto e a bibliografia: o serviço aceita imagens, mas a Bancada e a agente ainda não as enviam, então documento com `\\includegraphics` de arquivo da pessoa não compila por aqui. Pela conversa o PDF vai até 2 MB (teto dos arquivos da agente); acima disso a agente manda gerar na Bancada. Contêiner: 1 GB, 2 processadores, 128 processos.

**O que está instalado na imagem (`services/latex/Dockerfile`).**

| Peça | Versão | De onde | Conferência | Licença |
|---|---|---|---|---|
| Tectonic | 0.15.0 (binário estático musl, x86_64) | GitHub, `tectonic-typesetting/tectonic`, release `tectonic@0.15.0` | sha256 `dfb82876…3e6407` | MIT |
| Arquivos do TeX Live | `tlextras-2022.0r0.tar` (o pacote padrão do Tectonic 0.15) | `data1b.fullyjustified.net` | sha256 `425685e1…d7fe79` | Livres, uma por pacote (LPPL na maioria) |
| Python | 3.13 (`python:3.13-slim`) | Docker Hub | | PSF |

Os dois sha256 completos estão no Dockerfile e o build falha se o que baixou não bater. A imagem tem 4,8 GB. O "formato" do LaTeX é gerado no build, sem rede, compilando `aquecimento.tex`: se faltar arquivo no pacote, o build falha e o problema não chega a quem compila.

**O build baixa 2,9 GB** (cerca de 1 minuto na VPS atual) na primeira vez e sempre que o cache de build do servidor for limpo. Depois disso a camada fica em cache e o deploy não baixa de novo. Se `data1b.fullyjustified.net` estiver fora do ar num build sem cache, o serviço `latex` não sobe; o resto do deploy não depende dele.

**Medido na VPS (01/01/2027, contêineres descartáveis com as mesmas travas do compose).**

- Artigo em português com sumário, conta, figura PNG, tabela, TikZ e bibliografia: 3,5 s. Trabalho em abnTeX2 com citação: 2,2 s. Slides em beamer: 1,9 s. Gráfico com pgfplots, fórmula química e texto Unicode: 2,7 s.
- A conversa convertida pelo próprio site (markdown para LaTeX, com tabela, código, fórmula, link e referência): 1,3 s, compilou.
- Erro de comando: resposta em 0,2 s com a linha 3 e o trecho. Pacote que não existe: o nome do arquivo em `faltou`.
- Comando de sistema: não roda. Escrever em `/tmp`, `/dev/shm`, `/opt`, `/app` ou na pasta de cima: negado, nada ficou fora da pasta. Abrir o documento de outra compilação em andamento: fechado. Abrir o ambiente do serviço (`/proc/1/environ`): fechado. Abrir `/etc/hostname`: abre (arquivo público da imagem).
- Laço infinito: interrompido em 12 s (o teto do teste), sem processo sobrando. Cinco pedidos juntos: todos compilaram, o último em 10,7 s.
- De dentro do compilador: a internet e o site não respondem; a porta fecha a conexão que chega pelo lado dele. De fora, sem passar pela porta, o compilador não é alcançável.
- Pico de 377 MB no contêiner, nenhuma morte por memória, nada do documento no log.
- Depois da revisão (lançador no lugar do `preexec_fn`): o Tectonic roda como o usuário 21001 com os tetos aplicados (17 s de CPU, 64 MB por arquivo, 32 processos), oito pedidos juntos compilaram em 4,4 s e, depois de 20 falhas seguidas, o serviço seguiu compilando. Pasta acima do teto: interrompida em 0,7 s com o motivo `disco`.
- O Tectonic guarda em memória o que o documento escreve e só grava no fim. Por isso quem segura um documento que escreve sem parar é o teto de tempo e o de memória do contêiner; o teto da pasta é a segunda barreira.

**O que não faz.** `biblatex` com `biber` (não há biber: use BibTeX, natbib ou `biblatex` com `backend=bibtex`), `minted` e qualquer pacote que chame programa de fora, índice com `makeindex` e glossário com `makeglossaries`. Fonte do sistema pelo nome não existe; fonte do TeX Live pelo nome do arquivo funciona. Com bibliografia o serviço fixa quatro passadas, porque o Tectonic 0.15 não percebe quando o `.bbl` parou de mudar e repetiria seis.

**Como conferir.**

```bash
docker exec zaeon_latex python -c "import urllib.request; print(urllib.request.urlopen('http://127.0.0.1:8792/health').read().decode())"
```

Deve mostrar `"ok": true`, `"isolado": true`, `"pacotes": true` e `"formato": true`. `zaeon_latex_porta` só fica saudável se o compilador responder do outro lado.

**Na troca de servidor.** Nada a levar: a imagem é construída no deploy e o serviço não guarda dados. Conte com os 2,9 GB do primeiro build e com 5 GB de disco para a imagem. Em processador ARM é preciso trocar o binário do Tectonic (e o sha256) no Dockerfile: o fixado é x86_64.

## 7. Voz e vídeo do documento (`voice-engine`)

A voz da Zaeon é uma só, local: o `voice-engine`. Tudo que fala passa por `lib/voice/sintetizar.ts`: a voz da Aura, o podcast, a narração da aula, o vídeo do Studio e o **vídeo do documento**.

**Vídeo do documento (`lib/videodoc`).** Não gera arquivo de vídeo. São três etapas:

1. O modelo padrão da casa lê o documento e escreve o roteiro (5 a 8 slides, com a fala de cada frase); uma segunda chamada confere os fatos contra o texto.
2. O `voice-engine` narra frase a frase, duas de cada vez. A duração de cada áudio dá o tempo exato de cada slide.
3. O navegador toca: slides, destaque do trecho falado e a Zaeon holograma com a boca no volume da voz.

Fila: 2 vídeos gerando ao mesmo tempo, 6 novos por pessoa por dia. Um vídeo por documento; artigo com DOI é compartilhado.

**O motor de voz.** Kokoro-82M (as vozes `pf_dora` = `aura-f` e `pm_alex` = `aura-m`) rodando no onnxruntime, sem PyTorch. É o mesmo arranjo da voz da Escola de Anúbis. Piper (`pt_BR-faber-medium`) fica de reserva dentro da mesma imagem. Os dois modelos do Kokoro (337 MB) são baixados no build, conferidos por sha256 (`voice-engine/modelos.txt`), e o build só termina se o motor falar uma frase sem rede. Nada é baixado ao subir e não há volume.

**Por que foi trocado (medido na VPS em 02/01/2027).** O motor antigo (Kokoro em PyTorch) usava todas as 8 linhas de processamento numa máquina dividida com outros produtos e se atropelava.

| Medida | Antes (PyTorch, 8 linhas) | Agora (ONNX, 2 linhas, 2 vagas) |
|---|---|---|
| Frase de 4 s de áudio | 22 a 36 s | 2 a 3 s |
| Frase de 9 s de áudio | 36 a 39 s | 5 s |
| Vídeo de 40 frases (3 min 15 s de narração) | não fechava (prazo de 45 s por frase) | 67 a 70 s, frase mais lenta 4 a 5 s |
| Imagem | 2,6 GB | 1,4 GB |
| Memória depois de um vídeo | cerca de 0,9 GB parado | 1,3 GB |

Mais linhas não ajuda: com 4 linhas a mesma frase voltou a demorar. Se o servidor novo tiver processador folgado, meça antes de subir `ZAEON_TTS_THREADS`.

**Isolamento.** Sem credencial, `env_file`, volume ou porta pública. Raiz só de leitura, `/tmp` em memória (com execução, porque a biblioteca de pronúncia carrega dali), sem capacidades, usuário `nobody`. A telemetria do onnxruntime é desligada no código. O contêiner fica na rede comum do compose; ele não precisa de internet para falar.

**Variáveis.**

| Variável | Padrão | O que faz |
|---|---|---|
| `VOICE_ENGINE_URL` | `http://voice-engine:8004` (no compose) | Endereço do motor para o web e o worker |
| `ZAEON_TTS_THREADS` | 2 | Linhas de processamento por fala (1 a 16) |
| `ZAEON_TTS_VAGAS` | 2 | Falas ao mesmo tempo (1 a 8); as outras esperam. O vídeo narra 2 frases por vez (`TTS_PARALELO` em `lib/videodoc/gerar-server.ts`): mude os dois juntos |
| `VIDEO_DOC` | 1 | Servidor: gera o vídeo e abre `/api/videodoc`. `0` desliga |
| `NEXT_PUBLIC_VIDEO_DOC` | 1 | Navegador: mostra o card e o player. Valor de build: mudar pede novo deploy |

**Versões fixadas.** Python 3.12 (imagem `python:3.12-slim`), kokoro-onnx 0.6.1 (MIT), onnxruntime 1.32.0, numpy 2.5.5, piper-tts 1.3.0, fastapi 0.115.6, uvicorn 0.34.0, pydantic 2.10.4. Modelos: `kokoro-v1.0.onnx` e `voices-v1.0.bin` da versão `model-files-v1.0` do kokoro-onnx (Kokoro-82M, Apache-2.0).

**Como conferir.**

```bash
docker inspect zaeon_voice --format '{{.State.Health.Status}}'          # healthy
docker exec zaeon_web node -e "fetch(process.env.VOICE_ENGINE_URL+'/health').then(r=>r.text()).then(console.log)"
# {"status":"ok","voice":"aura-f","threads":2,"vagas":2}
docker exec zaeon_voice python -m pytest -q -p no:cacheprovider        # 12 testes
```

Uma frase curta tem de voltar em poucos segundos. Se levar dezenas de segundos, veja a carga da máquina e os dois tetos.

**Na troca de servidor.** Nada a levar: a imagem se refaz sozinha no deploy (precisa alcançar o GitHub e o Hugging Face uma vez, no build). O volume antigo `zaeon-beta_hf_cache` (pesos do PyTorch) não é mais usado e pode ser apagado.

**Limites.** Duas vozes em português (uma feminina, uma masculina). Não há clonagem de voz nem voz por agente. O vídeo não sai como arquivo para baixar. O motor não transcreve fala (isso é o próximo motor, Whisper).

## 8. Registro de instalações

Uma linha por coisa instalada em servidor, com a data, para a troca não depender de memória.

| Data | Servidor | O que | Como refazer |
|---|---|---|---|
| 2027-01-01 | VPS | Serviço `sandbox-codigo` (imagem construída no deploy) | Automático: está no compose e na lista do deploy |
| 2027-01-01 | VPS | `sandbox-codigo`: mais 6 pacotes na imagem (scikit-learn, statsmodels, networkx, seaborn, openpyxl, python-docx) e caderno | Automático: `requirements.txt` e `server.py` |
| 2027-01-01 | VPS | Serviço `pypi-proxy` (só biblioteca padrão do Python) | Automático: está no compose e na lista do deploy |
| 2027-01-01 | VPS | Serviço `sandbox-porta` (só biblioteca padrão do Python) e rede `sandbox_porta` | Automático: está no compose e na lista do deploy |
| 2027-01-01 | VPS | `sandbox-codigo` passa a rodar como root com cinco capacidades (um usuário do sistema por caderno) | Automático: `user` e `cap_add` no compose. Nada a criar no servidor: os usuários são só números |
| 2027-01-01 | VPS | `agente-navegador` passa a clicar e digitar (mesma imagem, código novo) | Automático: o deploy reconstrói a imagem quando `AGENTIC_MODE` está ligado |
| 2027-01-01 | VPS | `pdf-loader`: Tesseract 5.3.0 com português e inglês (apt) e pypdfium2 5.16.1 (pip) para o OCR; opendataloader-pdf fixado em 2.7.0; memória 896 MB → 2 GB; entra no deploy de sempre | Automático: `pdf-loader/Dockerfile`, `requirements.txt`, compose e lista do deploy |
| 2027-01-01 | VPS | Serviços `latex` (Tectonic 0.15.0 e TeX Live 2022 inteiro, 2,9 GB baixados no build, imagem de 4,8 GB) e `latex-porta`; rede `latex_interna` | Automático: `services/latex/Dockerfile`, compose e lista do deploy. Os usuários das compilações são só números (21000 em diante) |
| 2027-01-02 | VPS | `voice-engine` refeito: Kokoro em ONNX (kokoro-onnx 0.6.1, onnxruntime 1.32.0) no lugar do PyTorch, modelos (337 MB) na imagem, tetos de 2 linhas e 2 falas, usuário `nobody`, raiz só de leitura; entra no deploy de sempre. Vídeo do documento ligado por padrão | Automático: `voice-engine/Dockerfile`, `modelos.txt`, compose e lista do deploy. O volume `hf_cache` deixou de ser usado |
