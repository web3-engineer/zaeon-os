# Testes — #927: tela branca depois de um deploy

Quem estava com a Zaeon aberta durante um deploy e abria uma tela nova via a tela branca "Application error: a client-side exception has occurred". No console aparecia `ChunkLoadError: Loading chunk 60908 failed`.

## Por que o #756 não pegava

- O #756 já tinha o `AvisoVersaoNova`, que recarrega a página quando falta um pedaço do site. Mas ele só ouve erros **soltos na janela** (`window.onerror` e promessas sem `catch`).
- O `ChunkLoadError` do #927 acontece enquanto o React **desenha** a tela. O React segura esse erro na fronteira de erro e ele nunca chega à janela.
- O app não tinha fronteira de erro própria (`app/error.tsx`). Por isso o Next mostrava a tela padrão dele, branca e em inglês.

## O que muda

1. **`app/error.tsx` (novo):** pega o erro de uma tela. A navbar continua.
2. **`app/global-error.tsx` (novo):** pega o erro do próprio layout.
3. **`components/sistema/TelaDeErro.tsx` (novo), usada pelos dois:**
   - Pedaço que sumiu → recarrega **sozinha, uma vez**, e mostra "Atualizando a Zaeon…".
   - Se o erro voltar em menos de 1 minuto → nada de laço: aparece "Saiu uma versão nova da Zaeon" com o botão **Atualizar**.
   - Outro erro → "Algo deu errado nesta tela", com **Tentar de novo** e **Atualizar a página**.
   - O estilo é inline e igual ao aviso "demorando" do service worker. Assim a tela continua bonita mesmo se o pedaço que sumiu for o CSS.
4. **`lib/ui/versaoNova.ts`:** a regra "recarrega no máximo 1× por minuto" virou uma função (`recarregarSeForChunk`). O `AvisoVersaoNova` e a `TelaDeErro` usam a mesma regra e a mesma chave, então os dois juntos também não entram em laço.

### E o service worker?

- O `public/sw.js` **já busca a página nova primeiro** (network-first) e só usa a cópia guardada sem internet. Ele não entrega HTML velho.
- O problema era a aba já aberta pedir pedaços da versão antiga. Isso se resolve recarregando a página, que é o que a correção faz.
- Por isso o `sw.js` não mudou.

## Para o Martinez (`@web3-engineer`)

- Os dois arquivos novos ficam na raiz do `app/` e valem para o app inteiro. O `app/layout.tsx` **não** mudou.
- Nada de cota, provedor, rota de API ou schema.
- Do card, só para avisar: enquanto a página carrega, o menu mostra as chaves da tradução ("SITENAV.DOCS"…) antes dos nomes. Isso é da navbar e não mexi.

## Testes automáticos

- `lib/ui/versaoNova.test.ts`: recarrega e guarda a hora; o erro voltando em menos de 1 min não recarrega de novo; outro erro não recarrega; sem storage não quebra.
- `components/sistema/TelaDeErro.test.tsx`:
  - pedaço que sumiu → recarrega 1× e mostra "Atualizando";
  - o erro voltou → "Saiu uma versão nova" + Atualizar;
  - outro erro (pelo `app/error.tsx`) → aviso em português com Tentar de novo e Atualizar a página;
  - nada do texto em inglês.
- `components/sistema/AvisoVersaoNova.test.tsx` (#756) continua passando com a função nova.
- `npx tsc --noEmit` limpo.
- **Suíte inteira (`npx vitest run`, no Windows):**
  - 983 arquivos passam, 25 falham e 3 são pulados. Em testes: 9.518 passam, 67 falham e 129 são pulados.
  - Os 25 que falham são os mesmos de antes deste PR, sempre no Windows: `lib/agent/*` (compose, rea-agent, navegador, skills), `agentic-skill/runner`, `agents/noether`, `chat/figuras` e `chat/geometria`, `estudos/vitrine*`, `desbloqueioEstudo` e `moduloDoItem`, `flags/*`, `forja`, `leitor`, `octa/*`, `pentest`, `studio/storage` e `whatsapp`.
  - Nenhum deles é de `app/error`, `app/global-error`, `TelaDeErro` ou `versaoNova`.

## Ajustes da revisão (Sourcery no #929)

- **Sem laço sem memória:** se o navegador não deixa ler ou gravar a hora da recarga (sessionStorage bloqueado ou cheio), a página **não** recarrega sozinha e mostra direto "Saiu uma versão nova" com Atualizar. Antes, um erro que voltasse depois da recarga viraria laço infinito.
- **Relógio que voltou:** uma hora guardada no futuro não trava mais a recarga.
- **Erro que não é de deploy** fica no console (`[TelaDeErro]`, com o `digest` do Next) para dar para investigar. Não existe canal de diagnóstico no app, e criar um seria rota nova, área do Martinez.
- **Não mudou:** o Sourcery disse que a recarga perde edições do board ainda na fila. Mas, quando a tela de erro aparece, o board já saiu da tela e as edições já se perderam, com ou sem recarga.
- Testes: +3 (sem storage, relógio no futuro, console). Suíte inteira de novo: 9.520 passam, as mesmas 25 falhas conhecidas do Windows e nenhuma nova.

## Como testar em produção

1. Abra a Zaeon numa aba e deixe aberta, sem recarregar.
2. Espere um deploy entrar (qualquer merge na `main`).
3. Sem recarregar, abra uma tela que ainda não tinha aberto (por exemplo, Estudos antigos → Abrir board compartilhado, ou o fórum).
4. **Esperado:** aparece rapidinho "Atualizando a Zaeon…" e a tela abre na versão nova. Nada de tela branca em inglês.
5. No console pode aparecer o `ChunkLoadError` uma vez. É esperado: foi ele que disparou a recarga.

> Este PR só pode ser testado de verdade no deploy **seguinte** ao dele: a correção precisa já estar na aba aberta quando entrar a versão nova.

## Resultado dos testes

### 07/12 — deploy simulado em produção (commit `eaa2a695`, computador 1366)

Para não esperar outro merge, simulei o deploy na aba aberta: um script trocava o endereço dos pedaços novos (`/_next/static/chunks/*.js`) por um que não existe (404), como acontece quando a aba pede um pedaço da versão antiga.

| Passo | Resultado |
|---|---|
| Abrir o Laboratório e, com os pedaços "sumidos", abrir o Escritório | ✅ A página recarregou sozinha uma vez (o script da simulação sumiu) e a hora da recarga ficou guardada. Nada de tela branca. |
| Simular de novo em menos de 1 min e abrir o Marketplace | ✅ `ChunkLoadError` no console, **sem** nova recarga: apareceu "Saiu uma versão nova da Zaeon" com **Atualizar**, no visual da Zaeon. |
| Clicar em Atualizar | ✅ O Marketplace abriu normal. |

- Sem laço e sem a tela "Application error" em inglês em nenhum passo.
- Falta o teste de verdade: deixar uma aba aberta e esperar o próximo merge na `main`.
