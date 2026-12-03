# Testes — #905: apostilas e Three.js fora da home, setas do carrossel (02/12)

## O que muda

1. **Apostilas fora da home.** A vitrine da home (`CartaVitrine`, `ConhecimentoShowcase`, `TimelineIdeia`) importava `NOME_TIPO` e o tipo `ItemVitrine` de `lib/estudos/vitrine.ts`, que puxa `vitrineExemplos.ts` → `cadernosEstudo.ts` → todas as apostilas. Agora eles importam de `lib/estudos/vitrineTipos.ts`, um arquivo leve que não importa nada pesado. `vitrine.ts` continua reexportando tudo, então nenhum outro import muda.
2. **Three.js fora da home.** A pré-carga do cyberespaço (`hero-content` → `lib/cyber/precarga.ts` → `audio.ts` → `somMoto.ts` → `motoFisica.ts`) chegava em `neon.ts`, que faz `import * as THREE from "three"`, só por causa da flag `tronOn`. As flags `tronOn` e `tronUiOn` foram para `lib/cyber/neonFlag.ts` (sem nenhum import); o `motoFisica.ts` importa de lá e o `neon.ts` reexporta. Achado do Antigravity, conferido e feito no Claude Code. A pré-carga continua igual.
3. **Setas do carrossel.** Em `ConhecimentoShowcase.tsx`, a seta ‹ fica desabilitada (`disabled` e `aria-disabled`, mais apagada) no começo, e a › no fim. Elas se atualizam ao rolar, ao mudar o tamanho da janela e com `ResizeObserver`. O auto-scroll não mudou.

## Medição (`next build`, rota `/`)

| | Antes | Depois |
|---|---|---|
| First Load JS | 1 MB | 434 kB só com as apostilas fora; **267 kB** com o Three.js fora também (cerca de −74% no total) |
| Maior chunk da página | 1.795 kB (com as apostilas) | o de 652 kB que sobrou era o Three.js, que também saiu |

## Para o Martinez

- A landing é área sua: as mudanças 1 e 2 só movem tipos, um rótulo e duas flags de arquivo. Nada muda no visual nem nos dados, e a pré-carga do cyberespaço não mudou.
- Outros achados que ficaram de fora de propósito (mudam comportamento ou visual): adiar a pré-carga do cyberespaço, pausar animações fora da tela, o `return null` do `HomeLanding` e os `@import` de fontes. Ficam para conversar com você.
- Implementado com o Antigravity e conferido no Claude Code.

## Testes automáticos

- `lib/estudos/vitrineTipos.test.ts`: o arquivo leve não importa catálogos nem apostilas; `CartaVitrine` e `ConhecimentoShowcase` importam dele; `vitrine.ts` reexporta o mesmo `NOME_TIPO`.
- `lib/cyber/neonFlag.test.ts`: o arquivo das flags não importa nada; o `motoFisica` importa dele, e não do `neon`; o `neon` reexporta a mesma função. `lib/cyber` inteiro: 98 arquivos, 814 testes ✅.
- `components/main/ConhecimentoShowcase.test.tsx`: no começo a ‹ fica desabilitada; no fim, a ›; elas se atualizam com `scroll` e `resize`; funciona igual com "reduzir movimento".
- `tsc`: 0 erros.
- Área (`lib/estudos`, `components/estudos`, `components/main`): só falham 6 testes de skills que **já falhavam antes da mudança** no Windows (os `SKILL.md` com CRLF). Conferido rodando esses 4 arquivos no `main` sem a mudança: as mesmas 6 falhas.

## Como testar em produção

Depois do deploy, no computador:
1. Abra `https://zaeon.com.br` com o F12 aberto, na aba **Network** (Rede), com "Disable cache" marcado, e recarregue a página. O total de JS baixado deve estar bem menor (antes havia um arquivo `.js` de cerca de 1,8 MB).
2. Os cards da vitrine aparecem iguais a antes (nome do tipo, cores, raridade). Clique em entrar no Cyberespaço: ele abre normal.
3. Carrossel: no começo a seta ‹ fica apagada e não clica. Vá até o fim com a › e ela fica apagada no último card.
4. No celular: as mesmas setas, apagadas no começo e no fim.
5. Com "reduzir movimento" ligado: o carrossel fica parado, e as setas funcionam e se apagam do mesmo jeito.

## Resultado dos testes

Os testes de tela foram feitos na prévia local (build de produção) pelo Antigravity, a pedido da Giulia. Depois do deploy, a Giulia repetiu o 1 e o 2 (logado) em produção.

**Atenção:** o Three.js continua sendo baixado, só que **depois** de a página abrir, pela pré-carga do cyberespaço (que é de propósito). Ele deixou de atrasar a abertura da home.

| Teste | Resultado |
|---|---|
| `tsc` | ✅ 02/12: 0 erros |
| Testes novos | ✅ 02/12: passaram |
| Área (`lib/estudos`, `components/estudos`, `components/main`) | ✅ 02/12: só as 6 falhas que já existiam no Windows |
| `next build` (antes × depois) | ✅ 02/12: First Load JS de `/` 1 MB → 434 kB (apostilas) → 267 kB (Three.js) |
| `lib/cyber` | ✅ 02/12: 98 arquivos, 814 testes |
| 1. Menos JS na home | ✅ 02/12, prévia × zaeon.com.br atual (JS sem compressão, cache vazio, sem login): JS da abertura 3,74 MB → 1,23 MB (−67%); somando a pré-carga do cyberespaço depois do `load`, 5,51 MB → 3,68 MB (−1,83 MB). O arquivo das apostilas (1,8 MB) sumiu; o Three.js (652 kB) saiu da abertura e só vem na pré-carga, depois que a página carregou. ✅ 02/12, **produção** (filtro JS, recursos): 2,35 MB, antes cerca de 5,5 MB |
| 2. Vitrine igual | ✅ 02/12, prévia (build de produção local, commit edde95d9): os 38 cards do carrossel da home iguais, 0 erros no console. ✅ 02/12, **produção**: `/marketplace` logado, igual a antes |
| 2b. Cyberespaço abre normal pela home (a pré-carga continua) | ✅ 02/12, prévia: a pré-carga chega a 100%, a cena 3D aparece e "Entrar online" abre o login |
| 3. Setas no computador | ✅ 02/12, prévia (1280×800): no começo a ‹ fica apagada e não clica; no meio as duas ativas; no fim a › apagada |
| 4. Setas no celular | ✅ 02/12, prévia (390×844, toque): ‹ apagada no começo, › apagada no fim |
| 5. Reduzir movimento | ✅ 02/12, prévia: o carrossel fica parado; a › pula sem animação e as setas se apagam no começo e no fim |
