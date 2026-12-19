# Laboratório do estudo gerado — plano

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** um comando que gera um estudo inteiro (main × branch) fora de prod e um relatório HTML pra comparar.
**Architecture:** peças puras em `lib/estudo/gerador` (lições-chave, nota da curadoria) + scripts em `scripts/estudo-laboratorio` que rodam o `gerarLicao` real com banco em memória.
**Tech Stack:** TypeScript, tsx, vitest, marked (já no projeto), YouTube Data API v3.
**Spec:** docs/superpowers/specs/2026-12-13-laboratorio-estudo-design.md

## Global Constraints
- Nada grava no banco; nada liga em prod.
- YouTube só pela Data API v3 (`googleapis.com/youtube/v3`), chave `YOUTUBE_API_KEY`; nunca raspar `watch?v=`.
- Teto: intro + 1 lição-chave por fase (≤ 5 por estudo).
- Comentários: nunca o nome do autor no relatório; trechos ≤ 200 caracteres.
- Narração (TTS) só com `--narrar`.

## Review Focus
- Esqueleto sem nenhuma `chave: true` → ainda sai a intro + a 1ª lição de cada fase? (escolhe a de maior objetivo)
- YouTube sem chave / 403 de cota / comentários desligados (403 commentsDisabled) → curadoria vazia com motivo, não quebra.
- Lição que falha no gerador → o laboratório registra a falha e segue nas outras.
- Rodar o `main` (que não tem `fontes` nem `ehIntroducao`) com o mesmo script → o script não depende das peças novas para o lado `main`.
- Tema com aspas/acentos no nome da pasta de saída → slug seguro.

### Task 1: lições-chave (`lib/estudo/gerador/chave.ts`)
- `licoesChave(fases: {titulo: string; licoes: {titulo: string; objetivo?: string; chave?: boolean}[]}[]): Set<string>` — devolve TÍTULOS: a intro (1ª do Fundamento) + por fase a 1ª com `chave: true`, senão a de objetivo mais longo (fase 0 sem contar a intro).
- Testes: intro sempre; 1 por fase; respeita `chave`; fase sem chave escolhe o maior objetivo; nunca > fases+1.
- O esqueleto: `normalizarEsqueleto` preserva `chave: true` em `LicaoGerada`; o prompt pede "marque `chave: true` na lição de conceito mais difícil de cada fase".

### Task 2: nota da curadoria (`lib/estudo/gerador/curadoria.ts`)
- Puro: `notaDoVideo(v: {views; likes; comentarios: string[]; duracaoS}): {nota: number; sinais: {didatica; correcao; duvida}}`; `escolher(vs, n=2)`.
- Rede: `curarYoutube(busca, {fetchImpl, env, maxVideos=6, maxComentarios=40})` → `{videos: Curado[], motivo?: "sem_chave"|"cota"|"erro"}`; search (100 un.) → videos?part=statistics,contentDetails → commentThreads?order=relevance (403 = sem comentários, segue).
- `Curado = {id; titulo; canal; duracao; views; likes; nota; porque: string; trechos: string[]}` (sem autor).
- Testes com fetch falso: sem chave; 403 de cota; commentsDisabled; ordenação pela nota; trechos ≤ 200 sem autor.

### Task 3: script `rodar.mts`
- `tsx scripts/estudo-laboratorio/rodar.mts --tema "Deep Learning" [--raiz <checkout>] [--saida <dir>] [--limite N] [--rotulo novo|main] [--sem-video] [--narrar]`.
- Banco em memória que atende `estudo.findUnique/create`, `estudoArquivo.findFirst/findMany/create/findUnique`, `$runCommandRaw` (findAndModify/update de `geracao`).
- Importa do `--raiz` (`lib/estudo/gerador/{dominio,esqueleto,licao}`) — o mesmo script roda o main.
- Por lição: tempo, sucesso/erro, arquivos. Nas chaves (só lado novo): roteiro de vídeo (`lib/videodoc/roteiro`) + `curarYoutube`.
- Saída: `<saida>/<slug>/<rotulo>/resultado.json` + `licoes/NN-titulo.md`.

### Task 4: `relatorio.mts`
- `tsx scripts/estudo-laboratorio/relatorio.mts <dir-do-tema>` → `relatorio.html`: tabela main × novo (lições, palavras, citações distintas, refs, mermaid, exercícios, quiz, tempo, falhas), e cada lição renderizada (marked + mermaid por CDN), card de vídeo (slides do roteiro) e cards do YouTube.
- Métricas num módulo puro `metricas.ts` com teste.

### Task 5: rodar Deep Learning, escrever `RESULTADOS.md`, mandar o relatório.
