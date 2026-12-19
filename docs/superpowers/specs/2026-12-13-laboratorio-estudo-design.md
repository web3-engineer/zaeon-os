# Laboratório do estudo gerado — desenho (13/12/2026)

## Intenção
Prototipar o que é um BOM estudo antes de ir pra produção: dar um tema, gerar o estudo inteiro (4 módulos, todas as
lições, vídeos próprios nos momentos-chave, curadoria do YouTube) FORA de prod, e comparar lado a lado com o gerador
que está hoje na sala (o código do `main`). "Melhor" = mais descrição, mais detalhe, mais esquemas, mais referências
reais, guias mais interativos.

## Objetivos
- Um comando: tema → estudo completo em arquivos + relatório HTML com cada lição e os números (palavras, citações
  reais, esquemas mermaid, exercícios, tempo, quem escreveu).
- A mesma rodada com o gerador do `main` (o de prod) e o desta branch, no mesmo tema.
- Lições-chave marcadas pelo esqueleto: a introdução + no máximo 1 conceito difícil por módulo (teto 5 por estudo).
- Nas lições-chave: o roteiro do VÍDEO PRÓPRIO (motor do vídeo do documento, `lib/videodoc/roteiro`), mostrado como
  card pequeno; narração opcional (custa cota de TTS).
- Nas lições-chave: curadoria do YouTube pela API OFICIAL (busca → estatísticas → comentários mais relevantes →
  nota), com o porquê da escolha e o resumo do que os comentários dizem, sem nome de quem comentou.

## Não-objetivos (agora)
- Ligar nada em prod; gravar no banco; mexer no limite diário.
- Raspar a página do YouTube (viola os termos e o Google bloqueia IP de servidor) — só a Data API v3.
- Render de mp4 (o vídeo do documento já toca no navegador com slides + narração).

## Anti-objetivos
- Vídeo em toda lição (o "1º resultado da busca em toda lição" de hoje é o que se quer sair).
- Link ou referência inventada. Comentário com nome de pessoa na tela.

## Restrições
- Cota do YouTube: busca = 100 unidades, estatística/comentários = 1; 10 mil/dia → só lições-chave, com cache.
- TTS já levou 429 em prod: narração só com `--narrar`.
- Ler o banco de prod está vetado: a comparação é `main` × branch rodando aqui.
- Modelo: a cadeia `gerarForte` (gateway → hf-pro → Google). Sem gateway local, cai no Google; o relatório diz quem
  escreveu.

## Abordagens
1. **Script local + relatório HTML (escolhida).** Banco em memória, roda o `gerarLicao` de verdade (o mesmo código da
   fila), nas duas versões. Barato, repetível, nada em prod.
2. Preview dentro da sala (/zz-estudo com fixture) — mais fiel à tela, mas o dev server estoura memória; vira passo
   seguinte usando a saída do 1.
3. Gerar em staging/prod com a flag desligada — grava no banco real; fora.

## Peças
- `lib/estudo/gerador/chave.ts` (puro): marca as lições-chave a partir do que o esqueleto devolve (`chave: true`),
  com teto (intro sempre; 1 por fase).
- `lib/estudo/gerador/curadoria.ts`: YouTube Data API (search → videos → commentThreads) + nota PURA (visualizações,
  likes/visualização, sinais de didática nos comentários: "finalmente entendi", "melhor explicação", correção,
  pergunta) — testada sem rede.
- `scripts/estudo-laboratorio/rodar.mts`: tema → domínio → esqueleto → lições (banco em memória) → vídeos e curadoria
  nas lições-chave → `resultado.json` + `.md` por lição.
- `scripts/estudo-laboratorio/relatorio.mts`: um ou dois `resultado.json` → `relatorio.html` (markdown renderizado,
  mermaid, cards de vídeo e de YouTube, a tabela de números lado a lado).

## Fica com quem constrói
Pesos da nota da curadoria; o visual do relatório; o tamanho do teto de lições por rodada (`--limite`).
