# Testes — #907: Modo Leve (02/12)

> **PR em rascunho:** só entra se o Martinez concordar.

## O que muda

Uma opção nova na engrenagem: **Geral → Desempenho**, com Automático · Leve · Completo. Aplica na hora, sem recarregar, e fica salva no navegador (`localStorage`, chave `zaeon.ui.modoLeve`).

- **Completo:** o site fica exatamente igual a hoje.
- **Automático** (o padrão): o modo leve liga **só** com sinal forte:
  - GPU por software (aceleração desligada);
  - "economia de dados";
  - rede 2G;
  - "reduzir movimento" no sistema.

  Placa integrada, pouca RAM e poucos núcleos **não** ligam.
- **Leve:**
  - sem `backdrop-filter`, com fundo mais sólido onde o painel ficaria translúcido demais, nos temas claro e escuro;
  - animações decorativas pausadas;
  - Framer Motion com `reducedMotion="always"`;
  - o carrossel da home não anda sozinho (as setas continuam);
  - a home não monta a cena 3D do Cyberespaço (`NaveHorizonte`);
  - a pré-carga do Cyberespaço só começa no hover, foco ou toque do botão;
  - o avatar do laboratório (`ZaeonDocumentos`) fica na imagem parada, sem baixar o 3D;
  - os avatares do chat ficam no quadro parado (`useAmbienteAvatar`).

## Arquivos

- **Novos:**
  - `lib/ui/modoLeve.ts`: a regra pura, a preferência e a leitura da GPU uma vez por aba;
  - `lib/ui/useModoLeve.ts`: o hook, `false` no servidor;
  - `components/sistema/SincronizarModoLeve.tsx`: põe `html[data-modo-leve="1"]` e o `MotionConfig`.
- **Mudados:**
  - `app/layout.tsx`, `app/globals.css` e `components/sub/ConfigMenu.tsx`;
  - `components/main/ConhecimentoShowcase.tsx` e `CyberCta.tsx`;
  - `components/sub/hero-content.tsx` e `components/lounge/LoungeJanela.tsx`;
  - `components/research/ZaeonDocumentos.tsx` e `components/agents/avatar/hooks.ts`;
  - os 7 idiomas, com 8 chaves `configMenu.performance*` cada.
- **Não mexe:** os `@import` de fontes e o `HomeLanding`.

Implementado com o Antigravity e conferido no Claude Code. Na conferência, as traduções foram refeitas como um acréscimo de 8 linhas por idioma: o Antigravity tinha reformatado os 7 arquivos inteiros.

## Para o Martinez

- Muda o visual **só** de quem escolhe "Leve" ou cai no automático pelos sinais fortes.
- Uma pessoa com "reduzir movimento" ligado no sistema passa a ver, sem escolher nada, o avatar do laboratório parado e a home sem a cena 3D. Se preferir, o automático pode ficar só com GPU por software, economia de dados e 2G.
- Para conferir a lista de animações pausadas e os fundos sem blur: `app/globals.css`, no fim do arquivo.

## Testes automáticos

- `lib/ui/modoLeve.test.ts`:
  - placa integrada, pouca RAM, poucos núcleos e 3G **não** ligam;
  - software, economia de dados, 2G e reduzir movimento ligam;
  - "leve" e "cheio" sempre vencem;
  - a GPU é lida uma vez só.
- `components/sub/ConfigMenu.modoLeve.test.tsx`: o seletor Desempenho na gaveta Geral (`radiogroup`) grava a escolha e aplica `html[data-modo-leve="1"]` na hora.
- `tsc`: 0 erros. `i18n-check`: 7 idiomas, 860 chaves cada.
- Área (`lib/ui`, `components/sub`, `components/main`, `components/lounge`, `components/agents`, `components/research`, `components/sistema`): 32 arquivos, 207 testes ✅.

## Como testar (prévia ou produção)

1. **Completo igual a hoje:** com "Completo", a home, o laboratório e o Cyberespaço ficam como antes, com o blur, o carrossel andando e a cena 3D.
2. **Escolher Leve:** engrenagem → Geral → Desempenho → **Leve**. Na hora, sem recarregar:
   - o blur some;
   - o carrossel para;
   - o texto dos painéis continua legível, nos temas **claro** e **escuro**.
3. **Fica salvo:** recarregue a página; continua "Leve".
4. **Home no Leve:** a seção do Cyberespaço não mostra a cena 3D. Ao passar o mouse no botão, a pré-carga começa, e o Cyberespaço abre normal.
5. **Laboratório no Leve:** o avatar aparece em imagem parada, e o F12 → Network não mostra os arquivos `.vrm`.
6. **Automático com "reduzir movimento":** no DevTools, F12 → ⋮ → More tools → Rendering → "prefers-reduced-motion: reduce". O modo leve liga.
7. **Automático em notebook comum** (placa integrada): o modo leve **não** liga.
8. **Voltar para Completo:** tudo volta na hora.

## Resultado dos testes

Medido na prévia (JS sem compressão, home, sem login): **Completo 3,70 MB; Leve 1,30 MB** (a pré-carga do cyberespaço, ~5,5 MB, só começa no hover do botão). zaeon.com.br hoje: 5,51 MB.

| Teste | Resultado |
|---|---|
| `tsc` | ✅ 02/12: 0 erros |
| `i18n-check` | ✅ 02/12: 7 idiomas, 860 chaves |
| Testes da área | ✅ 02/12: 32 arquivos, 207 testes |
| 1. Completo igual | ✅ 02/12, prévia (build de produção local): sem `data-modo-leve`, cena 3D e pré-carga como hoje |
| 2. Leve na hora, legível (claro e escuro) | ✅ 02/12, prévia: blur some, cena 3D sai e carrossel para na hora; setas funcionam; tema claro legível. ⚠️ No escuro, o título da página aparecia de leve atrás do menu da engrenagem → corrigido (fundos opacos no Leve) e reconferido ✅ 02/12 no build df8db658: menu 100% opaco em cima do título |
| 3. Fica salvo | ✅ 02/12, prévia: continua Leve ao recarregar |
| 4. Home no Leve | ✅ 02/12, prévia: nada do cyberespaço/Three.js/sons baixa ao abrir; no hover do "Entrar online" a pré-carga começa e a barra enche |
| 5. Laboratório no Leve | ⏳ precisa de login: conferir em produção depois do merge |
| 6. Automático com reduzir movimento | ✅ 02/12, prévia (df8db658): com Automático e "reduzir movimento" emulado, o modo leve ligou sozinho (sem blur, carrossel parado, 0 canvas 3D, nada do cyberespaço baixado) |
| 7. Automático em notebook comum | ✅ 02/12, prévia: no Automático o modo leve não liga |
| 8. Voltar para Completo | ✅ 02/12, prévia: blur e cena 3D voltam na hora |
