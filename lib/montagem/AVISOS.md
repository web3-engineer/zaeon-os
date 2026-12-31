# Avisos de licença — montagem de eletrônica

Os desenhos das peças da bancada vêm de pacotes de terceiros, instalados pelo npm numa versão travada
(`package.json`). Nenhum código deles foi copiado para este repositório; `catalogo.gerado.json` guarda só o
nome e o lugar dos pinos e o tamanho de cada peça, tirados do pacote por `scripts/montagem-catalogo.ts`.

| Pacote | Versão | Licença | Para quê |
| --- | --- | --- | --- |
| `@wokwi/elements` | 1.9.2 | MIT, © 2020 Uri Shaked (o arquivo `LICENSE` vai dentro do pacote) | o desenho das peças (Arduino, LED, resistor, sensores…) |
| `lit`, `lit-html`, `lit-element`, `@lit/reactive-element`, `@lit-labs/ssr-dom-shim` | 3.3.3 · 3.3.3 · 4.2.2 · 2.1.2 · 1.6.0 | BSD-3-Clause, © Google LLC | a base dos elementos do pacote acima |

Os nomes "Arduino" e "ESP32" e a aparência das placas são dos seus donos; aqui aparecem só para identificar a
peça numa lição.
