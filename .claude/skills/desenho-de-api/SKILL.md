---
name: desenho-de-api
description: Desenha ou revisa a interface de um serviço (API web) — recursos, rotas, formatos de entrada e saída, erros, autenticação, paginação, repetição segura e versões — e entrega o contrato escrito antes do código. Use quando o aluno for criar um backend, expor dados para um aplicativo ou site, integrar dois sistemas, ou pedir revisão de rotas que já existem. Não publica nada nem chama serviços do aluno.
license: Apache-2.0
runtime: ts
risk: read
minPlan: free
courseTags:
  - engenharia-de-software
  - programacao
  - backend
metadata:
  zaeon-familia: procedimento
  zaeon-titulo: Desenho de API
  zaeon-subtitulo: O contrato do serviço escrito antes do código, com erros, permissões e limites pensados
  zaeon-modelo: engrenagem
  zaeon-tags: API, backend, rotas, contrato, autenticação, integração
  zaeon-entrega: a tabela de rotas com entrada, saída e erros; as regras de permissão por rota; paginação, limites e repetição segura; a lista do que quebra quem já usa
---

# Desenho de API

Procedimento para escrever o contrato de um serviço antes de programá-lo.

## Quem usa e para quê

Pergunte quem vai chamar (o próprio site, um aplicativo, outro sistema, terceiros) e liste as
tarefas que essa pessoa ou programa precisa cumprir. Cada rota existe por causa de uma tarefa.

## Recursos e rotas

- Nomeie as coisas (substantivos no plural), não as ações. A ação é o método: ler, criar,
  substituir, alterar parte, apagar.
- Ler nunca muda nada. Criar devolve o que foi criado e onde ele mora.
- Para cada rota escreva: quem pode chamar, o que entra (com tipo e o que é obrigatório), o que
  sai, e cada erro possível.

## Erros

Um formato só para todos os erros: um código estável para o programa, uma frase para a pessoa e
o campo que causou. Separe "você mandou errado", "você não entrou", "você entrou mas não pode",
"não existe", "conflito" e "o problema é nosso". Nunca devolva detalhe interno (pilha, consulta,
caminho de arquivo).

## Permissão

Diga, rota por rota, quem pode. A identidade vem da sessão ou da credencial, nunca de um campo
que o cliente manda. Conferir se a pessoa entrou não basta: confira se aquele item é dela.

## O que quase sempre falta

- **Paginação** em toda lista, com teto de tamanho e ordem estável.
- **Repetição segura**: chamar duas vezes a mesma criação (rede caiu, a pessoa clicou de novo)
  não pode criar dois. Peça uma chave de repetição ou torne a operação naturalmente repetível.
- **Limite de uso** por pessoa ou credencial, e o que a resposta diz quando estoura.
- **Validação na borda**: tamanho máximo de tudo que entra; tipo e faixa de cada campo.
- **Tempo**: data sempre com fuso, num formato só.

## Versões

Acrescentar campo opcional não quebra ninguém; remover, renomear ou mudar o sentido quebra. Toda
mudança que quebra vem com versão nova, prazo para a antiga e aviso a quem usa.

## No fim

Entregue a tabela de rotas, um exemplo de chamada e de resposta para cada uma, e a lista do que
ficou em aberto. Se o aluno quiser, escreva o contrato no formato de descrição de API que o
projeto dele já usa.

## Limites

- **Não publica nada e não chama serviço do aluno.**
- **Não recebe chave, senha nem credencial na conversa.** Se o aluno colar uma, avise para
  trocá-la e siga sem usá-la.
- **Não garante segurança.** Aponta as falhas comuns; revisão de segurança de verdade é outro
  trabalho.
