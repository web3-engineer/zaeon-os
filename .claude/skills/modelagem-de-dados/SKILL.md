---
name: modelagem-de-dados
description: Desenha ou revisa o modelo de dados de um sistema — entidades, relações, chaves, índices e regras de integridade — a partir das perguntas que o sistema precisa responder, e mostra o resultado como diagrama entidade-relacionamento e como esquema. Use quando o aluno for criar um banco de dados, perguntar como guardar alguma coisa, tiver consulta lenta, ou quiser revisar um esquema. Serve para banco relacional e para banco de documentos. Não executa nada no banco do aluno.
license: Apache-2.0
runtime: ts
risk: read
minPlan: free
courseTags:
  - banco-de-dados
  - engenharia-de-software
  - programacao
metadata:
  zaeon-familia: procedimento
  zaeon-titulo: Modelagem de dados
  zaeon-subtitulo: Das perguntas que o sistema precisa responder ao esquema, com chaves e índices justificados
  zaeon-modelo: engrenagem
  zaeon-tags: banco de dados, modelagem, entidade-relacionamento, índices, esquema
  zaeon-entrega: a lista das perguntas que o banco responde; o diagrama entidade-relacionamento; o esquema com chaves e regras; os índices com a consulta que cada um serve; o plano de mudança sem perda de dado
---

# Modelagem de dados

Procedimento para desenhar um banco a partir do uso, não da intuição.

## Comece pelas perguntas

Liste com o aluno as perguntas que o sistema vai fazer ao banco, da mais frequente para a mais
rara, e o que é gravado e com que frequência. O modelo serve a essa lista; o que não responde a
nenhuma pergunta não entra.

## Entidades e relações

- Cada entidade é uma coisa com identidade própria e vida própria. Atributo não é entidade.
- Para cada relação, diga quantos de cada lado (um para um, um para muitos, muitos para muitos)
  e se é obrigatória.
- Mostre como **diagrama entidade-relacionamento** (a casa desenha diagramas: use o tipo "er").

## Chaves e integridade

- Toda entidade tem uma chave que nunca muda. Dado do mundo (e-mail, documento) não é chave,
  porque muda; vira campo com regra de unicidade.
- Escreva as regras que o banco garante sozinho: obrigatório, único, referência válida, faixa de
  valor. O que só o código garante, diga que é só o código.
- Decida o que acontece ao apagar: apaga junto, impede ou deixa órfão de propósito.

## Relacional ou documentos

- **Relacional**: uma tabela por entidade, sem repetir dado; junte na consulta. Repita dado só
  com motivo medido, e diga quem mantém as cópias iguais.
- **Documentos**: guarde junto o que é lido junto e tem dono único; referencie o que é
  compartilhado ou cresce sem limite. Lista dentro de documento precisa de teto.

## Índices

Um índice por pergunta frequente que precise dele, com a consulta ao lado. Índice custa na
gravação: não crie "por garantia". Para consulta lenta, peça o plano de execução antes de propor.

## Mudança sem perda

Toda mudança de esquema vem com os passos: acrescentar antes de remover, preencher o dado antigo,
trocar o código, e só então apagar o que sobrou. Diga o que não tem volta.

## Limites

- **Não executa nada no banco do aluno** e não pede senha nem endereço de banco.
- **Não adivinha volume.** Quantidade de registros e frequência vêm do aluno.
- **Dado pessoal** pede cuidado próprio: guardar o mínimo, dizer por quanto tempo e quem acessa.
