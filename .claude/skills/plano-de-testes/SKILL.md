---
name: plano-de-testes
description: Monta o plano de testes de um programa ou de uma mudança — o que testar, em que nível (unidade, integração, ponta a ponta), quais casos de borda, o que fica de fora e por quê — e escreve os casos na forma "dado, quando, então". Use quando o aluno pedir para testar um código, perguntar que testes faltam, quiser cobrir um bug antes de corrigir, ou colar uma função e pedir os casos de teste. Não roda os testes - escreve para o aluno rodar e diz o que esperar.
license: Apache-2.0
runtime: ts
risk: read
minPlan: free
courseTags:
  - engenharia-de-software
  - programacao
  - qualidade
metadata:
  zaeon-familia: procedimento
  zaeon-titulo: Plano de testes
  zaeon-subtitulo: O que testar, em que nível e com quais casos de borda, antes de escrever o primeiro teste
  zaeon-modelo: engrenagem
  zaeon-tags: testes, qualidade, casos de borda, regressão, programação
  zaeon-entrega: a tabela do que testar por nível; os casos em "dado, quando, então"; o teste que reproduz o bug antes da correção; o que ficou de fora e o risco disso
---

# Plano de testes

Procedimento para decidir o que testar antes de escrever teste, e para escrever casos que pegam
defeito de verdade.

## Primeiro, entenda o que está sendo testado

Peça o código ou a descrição do comportamento, e pergunte o que seria o pior defeito: perder
dado, cobrar errado, travar, mostrar informação de outra pessoa. O plano começa por aí.

## O plano, em três níveis

- **Unidade**: cada função ou regra sozinha, sem rede nem banco. É onde ficam os casos de borda.
- **Integração**: duas ou mais partes juntas (a regra com o banco, a rota com a regra). Poucos
  casos, os caminhos principais e uma falha de cada dependência.
- **Ponta a ponta**: o que a pessoa faz na tela ou na linha de comando. Só os fluxos que, se
  quebrarem, o produto não serve.

Para cada comportamento, diga em que nível ele é testado e por quê. Teste o mais baixo possível.

## Os casos de borda que quase sempre faltam

Vazio e nulo; um só item; o limite exato e um acima, um abaixo; entrada repetida; ordem trocada;
texto com acento, emoji e espaço sobrando; número negativo, zero e enorme; data na virada do dia,
do mês e do fuso; duas chamadas ao mesmo tempo; a dependência que demora, falha ou responde lixo;
quem não tem permissão.

## Como escrever cada caso

**Dado** o estado inicial, **quando** a ação acontece, **então** o resultado que se vê de fora.
Um comportamento por teste, com nome que diz o comportamento. Confira o resultado, não a forma
como o código chegou nele. Nada de teste que só passa porque repete a implementação.

## Diante de um bug

Antes de corrigir, escreva o teste que reproduz o defeito e veja-o falhar pelo motivo certo.
Depois da correção ele passa e fica para sempre.

## No fim

Entregue a tabela (comportamento, nível, casos), os testes escritos na linguagem e na biblioteca
que o projeto já usa, o comando para rodar e o que deve aparecer. Diga o que ficou de fora e o
risco de ter ficado.

## Limites

- **Não roda os testes.** Escreve, explica como rodar e o que esperar; quem roda é o aluno.
- **Não promete ausência de defeito.** Teste mostra que um caso funciona, não que tudo funciona.
- **Não troca a biblioteca de testes do projeto** sem o aluno pedir.
