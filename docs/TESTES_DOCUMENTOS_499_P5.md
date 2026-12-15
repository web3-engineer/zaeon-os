# Testes do #499 (Parte 5): citação verificada (`TRECHOS_EM_PAPEL`) e clique abrindo o PDF na página

Pedido da issue [#499](https://github.com/web3-engineer/zaeon-os/issues/499) (Parte 5): ligar `TRECHOS_EM_PAPEL` por padrão, entregar citações literais verificadas com `p. N`, preservar o `bbox` vindo do `pdf-loader` e fazer o clique na citação abrir o PDF na página exata com destaque visual (inclusive no chat único e na folha de trechos).

## O que muda

### 1. `TRECHOS_EM_PAPEL` ligado por padrão + verificação automática nos anexos ([`lib/trechos/server.ts`](../lib/trechos/server.ts), [`lib/agent/runChatTurn.ts`](../lib/agent/runChatTurn.ts))
- `trechosEmPapelLigado` passa a ter padrão `true` (`TRECHOS_EM_PAPEL=0`/`off`/`false` segue como kill-switch).
- `runChatTurn` dispara `acharTrechosDaPessoa` não apenas para perguntas explícitas (`pedeTrechos`), mas também quando há anexo de texto no turno, permitindo que citações literais + `p. N` apareçam nas respostas com anexo.
- `acharTrechosDaPessoa` aceita turnos sem `userId` sobre anexos (pulando busca SQL no banco, sem falhar).

### 2. Propagação do `bbox` do `pdf-loader` até `TrechoEmPapel` ([`lib/agent/anexos.ts`](../lib/agent/anexos.ts), [`lib/agent/anexos-server.ts`](../lib/agent/anexos-server.ts), [`lib/agent/contracts.ts`](../lib/agent/contracts.ts), [`lib/trechos/achar.ts`](../lib/trechos/achar.ts))
- `AnexoDoTurno` passa a preservar `blocos` (`{ page, bbox, text }[]`) vindos de `lerPdf` / `pdf-loader`.
- `acharBboxDoTrecho` casa a citação literal verificada com o bloco correspondente na mesma página e preenche `TrechoEmPapel.bbox` (e `TrechoEmPapel.pdfUrl` opcional).

### 3. Clique na citação abre o PDF na página com destaque no chat único ([`lib/chat/irParaFontePdf.ts`](../lib/chat/irParaFontePdf.ts), [`components/trechos/FolhaDePapel.tsx`](../components/trechos/FolhaDePapel.tsx), [`components/study/StructuredAnswerView.tsx`](../components/study/StructuredAnswerView.tsx), [`components/chat/useAnexoChat.tsx`](../components/chat/useAnexoChat.tsx), [`components/study/StudyCoworkChat.tsx`](../components/study/StudyCoworkChat.tsx), [`app/research-lab/PdfViewer.tsx`](../app/research-lab/PdfViewer.tsx))
- `despacharFontePdf` emite `zaeon:abrirFontePdf` (atendido pelo chat único para abrir a aba `studioKind: "pdf"` do arquivo correspondente da biblioteca ou do anexo atual) e `zaeon:gotoSource` com `{ pdfUrl, page, citacao, bbox }`.
- `FolhaDePapel` (título/página) e `StructuredAnswerView` (`Fontes`) agora são clicáveis para abrir a página citada.
- `PdfViewer` passa a aplicar destaque visual sobre o `bbox` (via `viewport.convertToViewportRectangle`) ou sobre os trechos equivalentes da camada de texto (`.textLayer`) ao rolar para a página — inclusive quando o leitor acabou de montar (`pendingGotoRef`).

## Testes automáticos e verificação

- `lib/chat/irParaFontePdf.test.ts` (3 testes): extração de página inicial, matching por URL/anexo/id/título e despacho de `zaeon:abrirFontePdf` + `zaeon:gotoSource`.
- `lib/trechos/achar.test.ts`: `trechosEmPapelLigado` ativo por padrão + propagação de `bbox` do `pdf-loader` no `TrechoEmPapel` verificado.
- `npx vitest run` (9 suítes cobrindo `trechos/achar`, `trechos/literal`, `chat/irParaFontePdf`, `anexos`, `toolsAnexo`, `aura-harness.anexo`, `runChatTurn`, `runChatTurn.cache`, `useAnexoChat`): **144/144 passando**.
- `NODE_OPTIONS="--max-old-space-size=4096" npx tsc --noEmit`: **0 erros**.
- `npx eslint` nos arquivos alterados e novos: **0 erros**.
