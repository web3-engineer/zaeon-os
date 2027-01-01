# pdf-loader — leitura estruturada de PDF

Microserviço FastAPI que envolve o [opendataloader-pdf](https://github.com/opendataloader-project/opendataloader-pdf)
para extrair PDF de forma **estruturada** (ordem de leitura multi-coluna,
títulos/seções, tabelas → Markdown, e JSON com `bounding box` por bloco).

Substitui a extração "crua" do `pdf.js` (`lib/scholar/pdf.ts`) quando
`PDF_LOADER_URL` está setado no `web`; com fallback automático pro pdf.js.

## Endpoints
- `POST /extract` — `multipart` com `file` **ou** JSON `{ "url": "<pdf>" }`.
  Resposta: `{ "markdown", "paragraphs": [{idx,page,text}], "blocks": [{type,page,bbox,text}] }`,
  mais `"ocr": { "paginas": [...], "faltaram": n }` quando alguma página foi lida por OCR.
- `GET /health` — `{ ok, mode, ocr }`.

## OCR de PDF escaneado
Página que é só imagem passa pelo `ocr.py` (PDFium transforma em imagem, Tesseract lê em português e inglês).
Ligado por padrão; `PDF_LOADER_OCR=0` desliga. Limites, medidas e versões: `docs/INFRA_SERVICOS.md`, seção 5.

## Modo FAST (padrão nesta VPS)
- `PDF_LOADER_HYBRID=0` (fixo aqui): sem o modo híbrido do opendataloader (SmolVLM / fórmulas), que pede
  2–4 GB e um serviço à parte. O OCR daqui é o Tesseract (acima). Container limitado a `1536m`.
- `sanitize=on` remove texto oculto / prompt-injection; cabeçalho/rodapé filtrados.
- `JAVA_TOOL_OPTIONS=-Xmx512m`, timeout `PDF_LOADER_TIMEOUT=30`s, upload `PDF_LOADER_MAX_MB=25`.

## Licença / atribuição
opendataloader-pdf, Tesseract e os dados de idioma são **Apache License 2.0**; pypdfium2/PDFium é Apache 2.0 / BSD
(uso comercial OK). Este serviço apenas
instala o pacote via pip; o `NOTICE`/licença viajam com o pacote. Veja o repositório
upstream para o `NOTICE` completo.
