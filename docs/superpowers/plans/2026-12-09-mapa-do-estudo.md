# Mapa do estudo (fatia 1) Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Todo estudo da Sala de Estudos ganha a vista "Mapa vivo": o estudo vira um mapa único desenhado em 7 estilos à escolha da pessoa, com um seletor de interruptores na moldura.

**Architecture:** Um formato puro (`lib/estudo/mapa`) com o mapa derivado da árvore + progresso + autores dos arquivos; 7 componentes SVG que desenham QUALQUER mapa, registrados num índice; um seletor de interruptores (radiogroup) que salva a escolha por pessoa no localStorage; a vista entra na sala ao lado de "Ver mapa" (o blueprint). Sem banco nesta fatia.

**Tech Stack:** Next.js App Router, React 19 client components, SVG puro (sem libs de gráfico), vitest + @testing-library/react (jsdom), Tailwind + `components/estudo/estilo.ts`.

**Spec:** `docs/superpowers/specs/2026-12-09-estudo-generativo-coletivo-design.md` (seções 3, 4 e 11; fatia 1).

## Global Constraints

- Texto visível em PT-BR. Paleta e fontes só de `components/estudo/estilo.ts` (`C`, `LETRA`, `MONO`).
- Estados do mapa: `"feito" | "agora" | "falta" | "falhou"`; cores: feito `C.verde`, agora `C.ambar`, falta `rgba(232,246,255,.28)`, falhou `C.coral`.
- Os 7 estilos, nesta ordem e com estes nomes: `circuito` "Circuito" (padrão), `bolhas` "Bolhas", `aneis` "Anéis", `grafo` "Grafo vivo", `torres` "Torres isométricas", `linha` "Linha do tempo", `constelacao` "Constelação".
- Escolha salva em `localStorage` na chave `zaeon.mapa.estilo:<userId>` (sem userId: `zaeon.mapa.estilo`).
- Animação só com `prefers-reduced-motion: no-preference` e parada sob `.z-pausado` (como as engrenagens).
- O seletor NÃO é uma fileira de botões solta: é uma régua de interruptores presa à moldura do mapa (alavanca + LED âmbar no ativo + miniatura).
- Nada de nome de nó como chave de posição: sempre `id` (nomes repetem).
- Testes de componente terminam em `.test.tsx` (só esses rodam no vitest).

## Review Focus

- Estudo sem lições (árvore vazia ou só módulos vazios) → o mapa mostra só a raiz + "Nada para desenhar ainda", sem NaN no SVG.
- Nomes longos (80+ caracteres) → cortados com "…" no desenho e inteiros no `<title>` do nó.
- Mapa grande (60 nós) → todos os estilos desenham todos os nós, sem coordenadas NaN/Infinity.
- Nós com o mesmo nome em ramos diferentes → ambos aparecem (posição por id).
- Teclado no seletor: setas mudam o estilo, Tab entra/sai do grupo; leitor de tela anuncia "Estilo do mapa".

---

### Task 1: O mapa único (puro)

**Files:**
- Create: `lib/estudo/mapa/tipos.ts`, `lib/estudo/mapa/mapa.ts`
- Test: `lib/estudo/mapa/mapa.test.ts`

**Interfaces:**
- Produces:
  - `type EstadoNo = "feito" | "agora" | "falta" | "falhou"`
  - `type NoMapa = { id: string; pai: string | null; nome: string; tipo: string; estado: EstadoNo; autorId?: string; peso: number }`
  - `type MapaEstudo = { titulo: string; nos: NoMapa[]; relacoes: { de: string; para: string; rotulo?: string }[] }`
  - `type NoArvore = NoMapa & { filhos: NoArvore[]; pesoTotal: number }`
  - `montarArvore(m: MapaEstudo): NoArvore | null` — raiz = o nó com `pai === null` (o 1º); filhos na ordem de `nos`; `pesoTotal` = soma das folhas (folha = `max(peso, 1)`); nó cujo pai não existe vira filho da raiz.
  - `estadoAgregado(estados: EstadoNo[]): EstadoNo` — vazio → "falta"; tem "agora" → "agora"; todos "feito" → "feito"; tem "falhou" (e nenhum "agora") → "falhou"; senão → "falta" se nenhum feito, "agora" se misto feito+falta.
  - `folhas(n: NoArvore): NoArvore[]`, `profundidade(n: NoArvore): number`
  - `mapaDaArvore(e: { titulo: string; arvore: NoEstudo[] }, feitas: string[], autores: Record<string, string>): MapaEstudo` — raiz `"raiz"` com o título; módulo → nó `tipo "fase"`; lição → `tipo "licao"`, estado `feito` se está em `feitas`, `agora` se é a 1ª lição não feita na ordem da árvore, senão `falta`; pasta → `tipo "pasta"` (estado agregado dos filhos); `autorId` da lição = `autores[noId]` (o autor do arquivo mais recente na lição); estado de módulo/pasta = `estadoAgregado` dos filhos.
  - `cortar(nome: string, max: number): string` — corta com "…".

- [ ] **Step 1: Write the failing tests** em `lib/estudo/mapa/mapa.test.ts`:
  - `montarArvore` com raiz + 2 filhos + 1 neto: `pesoTotal` da raiz = 2 (folhas com peso 0 contam 1); nó órfão (`pai: "x"`) aparece sob a raiz; mapa sem nós → `null`.
  - `estadoAgregado`: `[]→"falta"`, `["feito","agora"]→"agora"`, `["feito","feito"]→"feito"`, `["feito","falhou"]→"falhou"`, `["feito","falta"]→"agora"`, `["falta","falta"]→"falta"`.
  - `mapaDaArvore` com 2 módulos × 2 lições e `feitas=[l11]`: l11 `feito`, l12 `agora`, l21/l22 `falta`; módulo 1 `agora`, módulo 2 `falta`; raiz nome = título; `autores={l11:"u1"}` → l11.autorId === "u1".
  - árvore vazia → só a raiz, `montarArvore(...)!.filhos.length === 0`.
  - `cortar("abcdef", 4) === "abc…"`, `cortar("abc", 4) === "abc"`.
- [ ] **Step 2:** `npx vitest run lib/estudo/mapa/mapa.test.ts` → FAIL (módulo não existe).
- [ ] **Step 3:** Implementar `tipos.ts` e `mapa.ts` com as assinaturas acima (`NoEstudo` de `lib/estudo/tipos`).
- [ ] **Step 4:** `npx vitest run lib/estudo/mapa/mapa.test.ts` → PASS.
- [ ] **Step 5:** Commit `feat(estudo): mapa único do estudo (formato puro)`.

### Task 2: Mapas de exemplo dos 4 domínios

**Files:**
- Create: `lib/estudo/mapa/exemplos.ts`
- Test: `lib/estudo/mapa/exemplos.test.ts`

**Interfaces:**
- Consumes: `MapaEstudo` (Task 1).
- Produces: `EXEMPLOS_MAPA: { dominio: "codigo" | "hardware" | "saude" | "pesquisa"; rotulo: string; obs: string; mapa: MapaEstudo }[]` — os 4 do protótipo (`mapa-universal-v2.html`): "API de pagamentos com Next.js", "Estação de umidade com ESP32", "Sistema cardiovascular", "Sono e memória em universitários", com estados, autores (`"g"`, `"m"`, `"a"`) e relações iguais ao protótipo. `AUTORES_EXEMPLO: Record<string, { nome: string; cor: string }>` = g Giulia `#c07ad8`, m Martinez `#5fbf8f`, a Ana `#3a9ee5`.

- [ ] **Step 1: Failing test:** cada exemplo monta árvore não nula; ids únicos; toda relação aponta pra ids existentes; cada um tem ≥ 1 nó de cada estado entre feito/agora/falta.
- [ ] **Step 2:** rodar → FAIL. **Step 3:** escrever os dados. **Step 4:** rodar → PASS.
- [ ] **Step 5:** Commit `feat(estudo): mapas de exemplo (código, hardware, saúde, pesquisa)`.

### Task 3: Os 7 estilos de desenho

**Files:**
- Create: `components/estudo/mapa/cores.ts`, `components/estudo/mapa/estilos/{Circuito,Bolhas,Aneis,Grafo,Torres,Linha,Constelacao}.tsx`, `components/estudo/mapa/estilos/index.ts`
- Test: `components/estudo/mapa/estilos/estilos.test.tsx`

**Interfaces:**
- Consumes: `montarArvore`, `folhas`, `cortar`, `NoArvore`, `MapaEstudo` (Task 1); `EXEMPLOS_MAPA` (Task 2, só nos testes).
- Produces:
  - `type EstiloMapa = "circuito" | "bolhas" | "aneis" | "grafo" | "torres" | "linha" | "constelacao"`
  - `type PropsEstilo = { mapa: MapaEstudo; corDoAutor: (autorId?: string) => string; selecionado?: string | null; onNo?: (id: string) => void }`
  - `ESTILOS: Record<EstiloMapa, { nome: string; Desenho: (p: PropsEstilo) => JSX.Element }>` e `ORDEM_ESTILOS: EstiloMapa[]` (a ordem dos Global Constraints).
  - `corDoEstado(e: EstadoNo): string` em `cores.ts`.
- Regras comuns a todo `Desenho`: um `<svg viewBox="0 0 400 400" role="img" aria-label="Mapa: <titulo>">`; cada nó desenhado é um `<g data-no={id}>` com `<title>{nome inteiro}</title>`, clicável (`onClick → onNo(id)`, `tabIndex=0`, Enter também); o selecionado ganha contorno âmbar; nomes cortados com `cortar`; nó `agora` com classe `z-mapa-pulsa`; árvore com só a raiz → texto "Nada para desenhar ainda". Layouts: portar os do protótipo (`mapa-universal-v2.html`), trocando chaves por nome por `id`; Anéis usam `pesoTotal` (≥ 1, nunca divide por 0); Grafo desenha `relacoes` como curvas âmbar tracejadas; Linha do tempo usa as colunas Fundamento · Prova · Produto · Final.
- CSS dos efeitos (`z-mapa-pulsa`, `z-mapa-corre`) entra em `CSS` de `components/estudo/estilo.ts`, dentro de `@media (prefers-reduced-motion: no-preference)`, e parado sob `.z-pausado`.

- [ ] **Step 1: Failing tests** (`estilos.test.tsx`, jsdom), para cada `ORDEM_ESTILOS` × cada `EXEMPLOS_MAPA`:
  - renderiza e o nº de `[data-no]` = nº de nós do mapa (Torres e Linha: = nº de folhas + nº de filhos da raiz — documentar no teste);
  - nenhum atributo do SVG contém `NaN` ou `Infinity`;
  - mapa de 60 nós gerado (raiz → 6 × 9 folhas, nomes repetidos "item") → mesmas duas asserções;
  - mapa só com raiz → contém "Nada para desenhar ainda";
  - clicar no 1º `[data-no]` chama `onNo` com o id dele; nome de 90 caracteres → texto visível termina em "…" e `<title>` tem o nome inteiro.
- [ ] **Step 2:** `npx vitest run components/estudo/mapa/estilos` → FAIL.
- [ ] **Step 3:** Implementar os 7 + índice + `cores.ts` + CSS.
- [ ] **Step 4:** rodar → PASS.
- [ ] **Step 5:** Commit `feat(estudo): 7 estilos de desenho do mapa`.

### Task 4: Seletor de interruptores + escolha por pessoa

**Files:**
- Create: `components/estudo/mapa/SeletorEstilo.tsx`, `components/estudo/mapa/useEstiloMapa.ts`
- Test: `components/estudo/mapa/SeletorEstilo.test.tsx`

**Interfaces:**
- Consumes: `ESTILOS`, `ORDEM_ESTILOS`, `EstiloMapa` (Task 3).
- Produces:
  - `SeletorEstilo(p: { valor: EstiloMapa; onChange: (e: EstiloMapa) => void }): JSX.Element` — `role="radiogroup"` `aria-label="Estilo do mapa"`; uma chave por estilo (`role="radio"`, `aria-checked`, roving tabindex: só a ativa tem `tabIndex=0`); setas ←/→/↑/↓ trocam e chamam `onChange` (com volta no fim); cada chave = miniatura SVG do estilo (ícone próprio de 20 px desenhado à mão, não o desenho inteiro) + alavanca (para baixo quando ativa) + LED âmbar aceso na ativa + nome embaixo; régua com cara de painel de controle (fundo `C.fundo`, parafusos nos cantos, borda `C.fio`).
  - `useEstiloMapa(userId: string | null): [EstiloMapa, (e: EstiloMapa) => void]` — lê/grava `zaeon.mapa.estilo:<userId>`; valor inválido no storage → `"circuito"`.

- [ ] **Step 1: Failing tests:** 7 `role=radio` na ordem; a de `valor` com `aria-checked="true"` e `tabIndex 0`, as outras `-1`; clique chama `onChange("aneis")`; `ArrowRight` na última chama `onChange("circuito")`; hook: grava `"grafo"` e outro render do hook com o mesmo userId lê `"grafo"`; storage com `"xyz"` → `"circuito"`.
- [ ] **Step 2:** rodar → FAIL. **Step 3:** implementar. **Step 4:** rodar → PASS.
- [ ] **Step 5:** Commit `feat(estudo): seletor de estilo do mapa em interruptores`.

### Task 5: A vista "Mapa vivo" na sala + prévia

**Files:**
- Create: `components/estudo/mapa/MapaDoEstudo.tsx`, `app/zz-mapa/page.tsx`
- Modify: `components/estudo/SalaEstudos.tsx` (tipo `Vista` ganha `"mapa-vivo"`; botão "Mapa vivo" antes de "Ver mapa"; `centro` da vista)
- Test: `components/estudo/mapa/MapaDoEstudo.test.tsx`; os testes existentes de `SalaEstudos.test.tsx` seguem verdes.

**Interfaces:**
- Consumes: Tasks 1, 3, 4; `GET /api/estudo/[id]` (já existe; devolve `estudo.arvore`, `estudo.titulo`, `feitas`, `arquivos[].noId/autorId/criadoEm`, e o `eu`/userId que `useEstudo` já usa).
- Produces:
  - `MapaDoEstudo(p: { mapa: MapaEstudo; userId: string | null; nomeDoAutor?: (id?: string) => string | undefined; corDoAutor?: (id?: string) => string }): JSX.Element` — moldura: cabeçalho (título + legenda de estados), a régua `SeletorEstilo` presa à borda de cima da moldura, a cena com o `Desenho` do estilo escolhido (`useEstiloMapa(userId)`), e a **ficha do nó** ao lado quando um nó é clicado (nome inteiro, tipo, estado em português, autor). Cor de autor padrão: hash estável do id numa paleta de 6 cores.
  - `MapaDoEstudoAberto(p: { estudoId: string }): JSX.Element` — busca `/api/estudo/<id>` uma vez, monta com `mapaDaArvore` (autores = autor do arquivo mais recente por `noId`) e desenha `MapaDoEstudo`; carregando → "Montando o mapa…"; erro → "Não deu para montar o mapa." + botão "Tentar de novo".
  - `/zz-mapa`: os 4 `EXEMPLOS_MAPA` em grade, cada um num `MapaDoEstudo` (userId `null`), um seletor comum no topo, sem login.

- [ ] **Step 1: Failing tests:** `MapaDoEstudo` com exemplo de código: radiogroup "Estilo do mapa" presente; trocar para "Anéis" troca o desenho (aparece `[data-estilo="aneis"]` — cada `Desenho` marca o `<svg>` com `data-estilo`); clicar num nó mostra a ficha com o nome inteiro e "Fazendo agora"/"Feito com prova"/"Falta"/"Falhou na prova". `MapaDoEstudoAberto` com `fetch` mockado: resposta ok → aparece o título; 500 → "Não deu para montar o mapa.".
- [ ] **Step 2:** rodar → FAIL. **Step 3:** implementar + ligar em `SalaEstudos` + página `/zz-mapa`. **Step 4:** `npx vitest run components/estudo` → PASS (todos, inclusive os antigos).
- [ ] **Step 5:** `npx tsc --noEmit` sem erros novos; `npx eslint` nos arquivos tocados.
- [ ] **Step 6:** Verificar no navegador: `/zz-mapa` (7 estilos × 4 exemplos, seletor por teclado e clique, ficha do nó) e screenshot pro dono.
- [ ] **Step 7:** Commit `feat(estudo): vista "Mapa vivo" na sala + prévia /zz-mapa`.
