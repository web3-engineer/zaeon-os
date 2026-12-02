# Testes — #905: apostilas fora da home e setas do carrossel (02/12)

## O que muda

1. **Apostilas fora da home.** A vitrine da home (`CartaVitrine`, `ConhecimentoShowcase`, `TimelineIdeia`) importava `NOME_TIPO` e o tipo `ItemVitrine` de `lib/estudos/vitrine.ts`, que puxa `vitrineExemplos.ts` → `cadernosEstudo.ts` → todas as apostilas. Agora eles importam de `lib/estudos/vitrineTipos.ts`, um arquivo leve que não importa nada pesado. `vitrine.ts` continua reexportando tudo, então nenhum outro import muda.
2. **Setas do carrossel.** Em `ConhecimentoShowcase.tsx`, a seta ‹ fica desabilitada (`disabled` e `aria-disabled`, mais apagada) no começo, e a › no fim. Elas se atualizam ao rolar, ao mudar o tamanho da janela e com `ResizeObserver`. O auto-scroll não mudou.

## Medição (`next build`, rota `/`)

| | Antes | Depois |
|---|---|---|
| First Load JS | 1 MB | **434 kB** (−590 kB, cerca de −58%) |
| Maior chunk da página | 1.795 kB (com as apostilas) | 652 kB (as apostilas saíram) |

## Para o Martinez

- A landing é área sua: a mudança 1 só move tipos e um rótulo de arquivo. Nada muda no visual nem nos dados.
- Implementado com o Antigravity e conferido no Claude Code.

## Testes automáticos

- `lib/estudos/vitrineTipos.test.ts`: o arquivo leve não importa catálogos nem apostilas; `CartaVitrine` e `ConhecimentoShowcase` importam dele; `vitrine.ts` reexporta o mesmo `NOME_TIPO`.
- `components/main/ConhecimentoShowcase.test.tsx`: no começo a ‹ fica desabilitada; no fim, a ›; elas se atualizam com `scroll` e `resize`; funciona igual com "reduzir movimento".
- `tsc`: 0 erros.
- Área (`lib/estudos`, `components/estudos`, `components/main`): só falham 6 testes de skills que **já falhavam antes da mudança** no Windows (os `SKILL.md` com CRLF). Conferido rodando esses 4 arquivos no `main` sem a mudança: as mesmas 6 falhas.

## Como testar em produção

Depois do deploy, no computador:
1. Abra `https://zaeon.com.br` com o F12 aberto, na aba **Network** (Rede), com "Disable cache" marcado, e recarregue a página. O total de JS baixado deve estar bem menor (antes havia um arquivo `.js` de cerca de 1,8 MB).
2. Os cards da vitrine aparecem iguais a antes (nome do tipo, cores, raridade).
3. Carrossel: no começo a seta ‹ fica apagada e não clica. Vá até o fim com a › e ela fica apagada no último card.
4. No celular: as mesmas setas, apagadas no começo e no fim.
5. Com "reduzir movimento" ligado: o carrossel fica parado, e as setas funcionam e se apagam do mesmo jeito.

## Resultado dos testes

| Teste | Resultado |
|---|---|
| `tsc` | ✅ 02/12: 0 erros |
| Testes novos | ✅ 02/12: passaram |
| Área (`lib/estudos`, `components/estudos`, `components/main`) | ✅ 02/12: só as 6 falhas que já existiam no Windows |
| `next build` (antes × depois) | ✅ 02/12: First Load JS de `/` 1 MB → 434 kB |
| 1. Menos JS na home (produção) | ⏳ |
| 2. Vitrine igual | ⏳ |
| 3. Setas no computador | ⏳ |
| 4. Setas no celular | ⏳ |
| 5. Reduzir movimento | ⏳ |
