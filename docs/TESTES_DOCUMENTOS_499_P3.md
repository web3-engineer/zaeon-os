# Testes do #499 (Parte 3): documento inteiro com página, busca no anexo e cache por hash

Pedido da issue [#499](https://github.com/web3-engineer/zaeon-os/issues/499) (Parte 3): fazer a Aura ler o documento inteiro sem o corte de ~40 páginas (`120.000` caracteres), preservar o texto por página, criar `buscar_no_anexo`, ajustar o teto de leitura ao contexto real do modelo e extrair uma única vez por hash no servidor.

## O que muda

### 1. Documento inteiro por página e teto do modelo ([`lib/agent/anexos.ts`](../lib/agent/anexos.ts))
- `AnexoDoTurno` passa a carregar `paginasTexto?: { pagina: number; texto: string }[]` (montado a partir dos parágrafos com página em `paginasDeParagrafos`) e `hash?: string`.
- Documentos indexados por página usam `MAX_CHARS_ANEXO_INDEXADO` (`2.000.000` chars) em vez do corte anterior em `MAX_CHARS_ANEXO` (`120.000` chars / ~40 páginas).
- `tetoDeLeituraDoModelo(modelo)` ajusta a janela por chamada de `ler_anexo` para o modelo ativo (Gemini `80k`, Claude `60k`, `gpt-oss-120b`/HF `36k`, `lfm2` local `16k`; fallback compatível `24k`).
- `trechoDoAnexo` aceita `pagina` para saltar direto para a página solicitada (ex.: `pagina: 120`) e marca `paginaInicio` no `claimDoTrecho`.

### 2. Tool `buscar_no_anexo` e integração no harness ([`lib/agent/toolsAnexo.ts`](../lib/agent/toolsAnexo.ts), [`lib/agent/runtime.ts`](../lib/agent/runtime.ts), [`lib/agents/capacidades.ts`](../lib/agents/capacidades.ts), [`lib/agent/capacidades.ts`](../lib/agent/capacidades.ts), [`lib/agent/aura-harness.ts`](../lib/agent/aura-harness.ts), [`lib/agent/runChatTurn.ts`](../lib/agent/runChatTurn.ts))
- Nova tool `buscar_no_anexo` (mesma disponibilidade por turno via `temAnexo`, `risk: "read"`, registrada em `runtime.ts` e `TOOLS_BASE`).
- Busca por página em todo o documento combinando ranqueamento lexical (BM25 + frase exata + boost para menções explícitas como `"p. 120"`) e similaridade vetorial opcional quando `RAG_EMBED=local` está ativo (com fallback silencioso caso falhe).
- Retorna os trechos com a página exata (`Anexo a1 "..." (p. N)` e `source: { title, page }`).
- Em documentos com mais de 8 páginas ou maiores que o teto de leitura do modelo, `passosDeAnexo` inclui `{ tool: "buscar_no_anexo", args: { pergunta } }` no plano junto com `ler_anexo`.
- `runChatTurn` repassa `hctx.modelo` para que `ler_anexo` use o teto real do modelo do turno.

### 3. Cache por hash SHA-256 no servidor e envio leve no cliente ([`lib/agent/anexos-cache.ts`](../lib/agent/anexos-cache.ts), [`lib/agent/anexos-server.ts`](../lib/agent/anexos-server.ts), [`app/api/ai/chat/route.ts`](../app/api/ai/chat/route.ts), [`lib/chat/anexoCliente.ts`](../lib/chat/anexoCliente.ts), [`components/chat/useAnexoChat.tsx`](../components/chat/useAnexoChat.tsx), [`lib/chat/auraClient.ts`](../lib/chat/auraClient.ts), [`components/study/StudyCoworkChat.tsx`](../components/study/StudyCoworkChat.tsx), [`components/research/ResearchChat.tsx`](../components/research/ResearchChat.tsx))
- No servidor: `anexosDoFileData` calcula o SHA-256 dos bytes e consulta `anexosCache` (L1 em memória + L2 em disco em `os.tmpdir()/zaeon-anexos-cache` isolado por usuário/hash, sobrevive a workers `CHAT_BG`), evitando reexecutar `pdf-loader`/`pdf.js` para o mesmo arquivo.
- Na rota `/api/ai/chat`: quando o cliente envia `anexoId` + `anexoNome` sem `fileData`, consulta `anexosDoCachePorHash`; em cache miss retorna HTTP `410` (`anexo_cache_miss`).
- No cliente: calcula o SHA-256 via Web Crypto (`useAnexoChat` / `fetchChatComAnexo`), envia `fileData` no 1º turno e apenas `{ anexoId, anexoNome }` nos seguintes, com retry transparente com `fileData` caso receba `410`.

## Testes automáticos

- `lib/agent/anexos.test.ts` (27 testes): documento de 150 páginas preserva todas as páginas sem corte em 120k; `tetoDeLeituraDoModelo`; `trechoDoAnexo(..., { pagina: 120 })`; `buscarNoAnexo` acha fato plantado na p. 120 por assunto e por número de página + score vetorial.
- `lib/agent/anexos-cache.test.ts` (3 testes): isolamento por `userId`, persistência L2 em disco + TTL, e extração executada apenas 1 vez no 1º turno com recuperação via `anexosDoCachePorHash`.
- `lib/agent/toolsAnexo.test.ts` (17 testes): registro e `permit` de `buscar_no_anexo`, retorno com `(p. 120)` e `source.page: 120`, fallback quando embedder falha, e `ler_anexo` por `pagina` + modelo Gemini.
- `lib/agent/aura-harness.anexo.test.ts` (14 testes): `passosDeAnexo` planeja `buscar_no_anexo` em PDF longo e turno completo de 150 páginas entrega `(p. 120)` e o fato plantado ao prompt do rascunho.
- `lib/chat/auraClient.test.ts` (15 testes): 1º turno manda `fileData`, 2º manda só `anexoId`, e `410` aciona retry automático com `fileData`.

## Como testar no app (logado)

1. Anexe um PDF grande (ex.: 150 páginas) com um termo ou número plantado apenas na p. 120.
2. Pergunte sobre esse fato: o harness deve acionar `buscar_no_anexo` e responder citando o conteúdo da p. 120 (sem o aviso de que leu só até a p. 41).
3. Envie uma segunda pergunta na mesma conversa e verifique na aba Network (`/api/ai/chat`) que o corpo envia `{ anexoId, anexoNome }` em vez de reenviar o `fileData` em base64.
4. No servidor/logs, confirme que a extração via `pdf-loader`/`pdf.js` ocorre apenas na primeira mensagem.

## Resultado dos testes

| Teste | Resultado |
|---|---|
| `anexos.test.ts` (27) + `anexos-cache.test.ts` (3) + `toolsAnexo.test.ts` (17) + `aura-harness.anexo.test.ts` (14) | ✅ 61/61 passando |
| `auraClient.test.ts` (15) + `anexosPr3.test.ts` (11) + `capacidades` (78 + 15) + `falhas` (9) + `useAnexoChat` (18) | ✅ 146/146 passando |
| `NODE_OPTIONS="--max-old-space-size=4096" npx tsc --noEmit` + `eslint` nos arquivos alterados | ✅ 0 erros |
| Teste logado no app com PDF real | ⏳ validar em ambiente com sessão e provedor LLM ativo |

