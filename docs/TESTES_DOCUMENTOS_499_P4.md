# Testes do #499 (Parte 4): ver a página (Visão HF + páginas escaneadas, figuras e tabelas + OCR opcional)

Pedido da issue [#499](https://github.com/web3-engineer/zaeon-os/issues/499) (Parte 4): quando a página não tiver texto (PDF escaneado) ou a pergunta for sobre figura/gráfico/tabela, renderizar a página como imagem PNG e enviá-la para um modelo de visão fora do Google (Hugging Face Router, #883 Parte 4), além de disponibilizar o toggle de OCR do `pdf-loader` com fallback seguro para RAM da VPS.

## O que muda

### 1. Visão multimodal pelo Hugging Face ([`lib/ai/descreverImagem.ts`](../lib/ai/descreverImagem.ts))
- `genHfMultimodal`: chama `${HF_ROUTER_URL}/v1/chat/completions` com `HF_TOKEN` enviando `image_url` (`data:<mime>;base64,...`) + `text`. Modelo configurável em `VISAO_HF_MODELOS` / `VISAO_HF_MODELO` (padrão `Qwen/Qwen2.5-VL-72B-Instruct`).
- `descreverImagem` tenta HF Vision primeiro (desligável via `VISAO_HF=0` ou `VISAO_PROVEDOR=vertex`), caindo no Vertex multimodal apenas se disponível.
- `visaoDisponivel()` retorna `true` quando há `HF_TOKEN` (visão HF ativa) ou credencial Vertex.

### 2. Renderização de página PDF -> PNG e suporte a PDFs escaneados ([`lib/pdf/renderPagina.ts`](../lib/pdf/renderPagina.ts), [`lib/agent/anexos.ts`](../lib/agent/anexos.ts), [`lib/agent/anexos-cache.ts`](../lib/agent/anexos-cache.ts), [`lib/agent/anexos-server.ts`](../lib/agent/anexos-server.ts))
- `renderPaginaPdf`: renderiza uma página 1-based via `pdftoppm -png` em diretório temporário isolado com limpeza automática e contagem de páginas em `contarPaginasPdf`.
- `AnexoDoTurno` passa a suportar `escaneado?: boolean` e `paginasSemTexto?: number[]`. Helpers puros `paginasSemTextoDe`, `perguntaPedeVisaoPagina` e `paginasAlvoVisao` identificam páginas sem texto útil (< 40 chars) e perguntas sobre figuras/gráficos/tabelas/quadros/mapas/esquemas.
- `anexosCache` armazena os bytes do PDF isolados por `userId + sha256` (`setPdfBytes` / `getPdfBytes`), permitindo renderizar sob demanda sem carregar bytes no JSON da fila BullMQ.
- Em `anexosDoFileData`, PDFs completamente escaneados não retornam mais `[]` silenciosamente quando há visão ativa: entram no harness com `escaneado: true` e `paginasSemTexto`.

### 3. Tool `ver_pagina_anexo` e integração no harness ([`lib/agent/toolsAnexo.ts`](../lib/agent/toolsAnexo.ts), [`lib/agent/runtime.ts`](../lib/agent/runtime.ts), [`lib/agents/capacidades.ts`](../lib/agents/capacidades.ts), [`lib/agent/capacidades.ts`](../lib/agent/capacidades.ts), [`lib/agent/aura-harness.ts`](../lib/agent/aura-harness.ts))
- Registrada em `runtime.ts` e incluída em `TOOLS_BASE` / `CAPACIDADES` com `risk: "read"`.
- `passosDeAnexo` aciona `ver_pagina_anexo` automaticamente para PDF escaneado ou quando uma pergunta com visão ativa cita gráfico/figura/tabela ou página sem texto extraído.

### 4. OCR opcional no `pdf-loader` com fallback seguro ([`docker-compose.beta.yml`](../docker-compose.beta.yml), [`pdf-loader/runner.py`](../pdf-loader/runner.py))
- `docker-compose.beta.yml` passa `PDF_LOADER_HYBRID=${PDF_LOADER_HYBRID:-0}` (padrão `0` para caber em 896 MB; elevar limite para >= 2 GB se ligar `1`).
- `pdf-loader/runner.py`: se `PDF_LOADER_HYBRID=1` falhar (ex.: pressão de RAM), faz fallback automático para modo FAST.

## Testes automáticos e verificação

- `lib/ai/descreverImagem.test.ts` (7 testes): HF Vision, payload OpenAI multimodal e `visaoDisponivel({ HF_TOKEN })`.
- `lib/pdf/renderPagina.test.ts` (2 testes): validação e renderização PNG em base64.
- `lib/agent/anexos.test.ts` (29 testes) + `lib/agent/anexos-cache.test.ts` (4 testes): páginas sem texto, pergunta visual, cache de bytes PDF e PDF escaneado com `escaneado: true`.
- `lib/agent/toolsAnexo.test.ts` (18 testes) + `lib/agent/aura-harness.anexo.test.ts` (15 testes): `ver_pagina_anexo` retornando `(leitura visual · p. N)` e plano com `ver_pagina_anexo`.
- `npx vitest run` (10 suítes relacionadas: `descreverImagem`, `renderPagina`, `anexos`, `anexos-cache`, `toolsAnexo`, `aura-harness.anexo`, `capacidades` de `lib/agent` e `lib/agents`, `runChatTurn`, `auraClient`): **203/203 testes passando**.
- `NODE_OPTIONS="--max-old-space-size=4096" npx tsc --noEmit`: **0 erros**.
- `npx eslint` nos arquivos alterados e novos: **0 erros**.

