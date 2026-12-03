# Testes — #909: Resposta certeira que não quebra + ajustes do board (02/12)

## O que muda

### Grupo 1: Resposta certeira (itens 1 a 3)

O diagnóstico em produção (02/12):
- a "Resposta certeira" deu `502` em 24 s, três vezes;
- a IA principal já é o Hugging Face (`/api/health` → `llm.primario: "huggingface"`);
- a busca de artigos responde (`/api/scholar/search`, 12 artigos em 1,5 s).

Sobrava a etapa **escrever a resposta** (`synthesize`), que não tinha plano B. Qualquer erro virava "O percursor não respondeu agora".

- **Plano B ao escrever** (`lib/estudos/harness-server.ts`): se a IA falhar ao escrever a resposta com citações, ou se a conferência das citações quebrar, o aluno recebe a **resposta sem fontes** (`responderSemFontes`, a mesma de quando não há texto de artigo) em vez do erro.
- **Artigo que não abre não derruba os outros:** um texto de artigo que falha ao baixar só sai da síntese.
- **Erro com a etapa:** se ainda assim quebrar, a rota `gerar` diz a etapa, só o nome ("buscar os artigos" ou "escrever a resposta"), e grava o motivo real no log (`[estudos] harness falhou (resposta, etapa …)`).
- **Mensagem certa por botão:**
  - Resposta certeira: "A Resposta certeira não respondeu agora (etapa: …) — tente de novo.";
  - Gerar percurso: "Não deu para gerar o percurso agora — tente de novo.";
  - nenhuma fala mais em "percursor".
- **Caixa de erro** (`components/estudos/BoardEstudos.tsx`): a frase fica em cima, com a largura toda, e "Tentar de novo" e "✕" embaixo, à direita.

## Testes automáticos

- `lib/estudos/harness-server.test.ts` (9):
  - caminho normal;
  - plano B quando a IA falha ao escrever e quando a conferência quebra;
  - artigo que não abre não derruba os outros;
  - etapa "buscar" e etapa "escrever" no erro;
  - as mensagens (sem "percursor").
- `tsc`: 0 erros.
- `components/estudos`, `app/api/estudos` e o teste novo: 18 arquivos, 130 testes ✅.
- `lib/estudos` e `lib/scholar`: só as 6 falhas que já existiam no Windows (os `SKILL.md` com CRLF).

## Como testar em produção

1. **Resposta certeira:** num card de Pergunta ("O que é regressão linear?"), clique em **Resposta certeira**. Deve aparecer uma resposta. Se a IA não conseguir citar artigos, aparece um card "Sem fonte acadêmica indexada" com a resposta, em vez do erro.
2. **Se der erro:** a mensagem diz a etapa e não fala em "percursor". Anote a etapa.
3. **Caixa de erro:** a frase legível em linhas normais, com "Tentar de novo" e "✕" embaixo. Para forçar o erro, use F12 → Network → **Offline** e clique em Resposta certeira.

## Resultado dos testes

| Teste | Resultado |
|---|---|
| `tsc` | ✅ 02/12: 0 erros |
| Testes automáticos do grupo 1 | ✅ 02/12: 9 novos; área 18 arquivos, 130 testes |
| 1. Resposta certeira responde | ⏳ |
| 2. Erro com a etapa | ⏳ |
| 3. Caixa de erro legível | ⏳ |
