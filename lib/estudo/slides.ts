/** SLIDES DO ESTUDO (PPTX): o estudo em apresentação, para abrir no PowerPoint, no Keynote, no Google Slides ou no LibreOffice.
 *  `slidesDoEstudo` é pura e decide o que vai em cada slide (capa, o que o estudo cobre, as lições de cada fase, um slide por lição
 *  com os pontos principais, e como a pessoa foi). `pptxBytes` escreve o arquivo: um PPTX é um ZIP de XML, fechado com o jszip já instalado.
 *  Só texto: sem imagem, sem animação, sem notas do apresentador. */
import { numerosDoEstudo } from "./infografico";
import type { ResumoDoEstudo } from "./resultado";
import { nomeDoArquivo } from "@/lib/docs/exportarMd";

export type Slide = { tipo: "capa" | "lista" | "numeros"; titulo: string; sub?: string; pontos: string[] };
export const MAX_SLIDES = 60, MAX_PONTOS = 5, MAX_LETRAS = 170;
const curto = (t: string, max = MAX_LETRAS) => { const s = t.replace(/\s+/g, " ").trim(); return s.length > max ? `${s.slice(0, max - 1).trimEnd()}…` : s; };

export function slidesDoEstudo(titulo: string, r: ResumoDoEstudo, o: { data?: string } = {}): Slide[] {
  const nome = curto(titulo || "Estudo", 120), out: Slide[] = [{ tipo: "capa", titulo: nome, sub: `Estudo feito na Zaeon${o.data ? `, ${o.data}` : ""}`, pontos: [] }];
  const fases = r.fases.filter((f) => f.licoes.length);
  // o que o estudo cobre: as fases, em páginas de 8
  for (let i = 0; i < fases.length; i += 8) out.push({ tipo: "lista", titulo: i ? "O que este estudo cobre (continuação)" : "O que este estudo cobre", pontos: fases.slice(i, i + 8).map((f, k) => curto(`${i + k + 1}. ${f.titulo} (${f.licoes.length} ${f.licoes.length === 1 ? "lição" : "lições"})`)) });
  const fim: Slide = { tipo: "numeros", titulo: "Como você foi", pontos: numerosDoEstudo(r).map((n) => `${n.valor} ${n.rotulo}`) };
  // o miolo: cada fase abre com as lições dela (em páginas de 8) e segue com um slide por lição que tem pontos principais
  const miolo: { s: Slide; licao: boolean }[] = [];
  for (const f of fases) {
    for (let i = 0; i < f.licoes.length; i += 8) miolo.push({ licao: false, s: { tipo: "lista", titulo: curto(i ? `${f.titulo} (continuação)` : f.titulo, 110), pontos: f.licoes.slice(i, i + 8).map((l) => curto(`${l.numero} ${l.titulo}${l.feita ? " (feita)" : ""}`.trim())) } });
    for (const l of f.licoes) if (l.topicos.length) miolo.push({ licao: true, s: { tipo: "lista", titulo: curto(`${l.numero} ${l.titulo}`.trim(), 110), sub: curto(f.titulo, 110), pontos: l.topicos.slice(0, MAX_PONTOS).map((t) => curto(t)) } });
  }
  const cabem = Math.max(0, MAX_SLIDES - out.length - 1), fora = miolo.slice(cabem).filter((m) => m.licao).length;
  out.push(...miolo.slice(0, cabem).map((m) => m.s));
  if (miolo.length > cabem) fim.pontos.push(fora ? `${fora === 1 ? "Uma lição ficou" : `${fora} lições ficaram`} sem slide próprio nesta apresentação: o estudo inteiro está no arquivo de texto.` : "As últimas fases ficaram fora desta apresentação: o estudo inteiro está no arquivo de texto.");
  out.push(fim);
  return out;
}

// ── o arquivo ──
const NS = 'xmlns:a="http://schemas.openxmlformats.org/drawingml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships" xmlns:p="http://schemas.openxmlformats.org/presentationml/2006/main"';
const REL = "http://schemas.openxmlformats.org/officeDocument/2006/relationships", CAB = '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>\n';
const W = 12192000, H = 6858000, TINTA = "101820", SUAVE = "52606D", ACENTO = "0A7D8C";
/** texto seguro para XML: sem os caracteres de controle que o XML proíbe */
const x = (t: string) => t.replace(/[^\x09\x0A\x0D\x20-\uD7FF\uE000-\uFFFD]/g, "").replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c] as string));
const rels = (itens: [string, string, string][]) => `${CAB}<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">${itens.map(([id, tipo, alvo]) => `<Relationship Id="${id}" Type="${REL}/${tipo}" Target="${alvo}"/>`).join("")}</Relationships>`;
const letra = (sz: number, cor: string, negrito = false) => `<a:rPr lang="pt-BR" sz="${sz}"${negrito ? ' b="1"' : ""} dirty="0"><a:solidFill><a:srgbClr val="${cor}"/></a:solidFill><a:latin typeface="Arial"/></a:rPr>`;
const par = (t: string, sz: number, cor: string, o: { negrito?: boolean; marca?: boolean; folga?: number } = {}) =>
  `<a:p><a:pPr${o.marca ? ' marL="342900" indent="-342900"' : ""}>${o.folga ? `<a:spcBef><a:spcPts val="${o.folga}"/></a:spcBef>` : ""}${o.marca ? `<a:buClr><a:srgbClr val="${ACENTO}"/></a:buClr><a:buFont typeface="Arial"/><a:buChar char="•"/>` : "<a:buNone/>"}</a:pPr><a:r>${letra(sz, cor, o.negrito)}<a:t>${x(t)}</a:t></a:r></a:p>`;
const caixa = (id: number, nome: string, pos: [number, number, number, number], ps: string, ancora: "t" | "ctr" | "b" = "t") =>
  `<p:sp><p:nvSpPr><p:cNvPr id="${id}" name="${nome}"/><p:cNvSpPr txBox="1"/><p:nvPr/></p:nvSpPr><p:spPr><a:xfrm><a:off x="${pos[0]}" y="${pos[1]}"/><a:ext cx="${pos[2]}" cy="${pos[3]}"/></a:xfrm><a:prstGeom prst="rect"><a:avLst/></a:prstGeom><a:noFill/></p:spPr><p:txBody><a:bodyPr wrap="square" rtlCol="0" anchor="${ancora}"><a:normAutofit/></a:bodyPr><a:lstStyle/>${ps}</p:txBody></p:sp>`;
const faixa = (id: number) => `<p:sp><p:nvSpPr><p:cNvPr id="${id}" name="Faixa"/><p:cNvSpPr/><p:nvPr/></p:nvSpPr><p:spPr><a:xfrm><a:off x="0" y="0"/><a:ext cx="228600" cy="${H}"/></a:xfrm><a:prstGeom prst="rect"><a:avLst/></a:prstGeom><a:solidFill><a:srgbClr val="${ACENTO}"/></a:solidFill><a:ln><a:noFill/></a:ln></p:spPr></p:sp>`;
const ARVORE = '<p:nvGrpSpPr><p:cNvPr id="1" name=""/><p:cNvGrpSpPr/><p:nvPr/></p:nvGrpSpPr><p:grpSpPr><a:xfrm><a:off x="0" y="0"/><a:ext cx="0" cy="0"/><a:chOff x="0" y="0"/><a:chExt cx="0" cy="0"/></a:xfrm></p:grpSpPr>';
const M = 838200, L = W - 2 * M; // margem e largura útil

export function slideEmXml(s: Slide, n: number, total: number): string {
  const pe = caixa(9, "Rodapé", [M, H - 520000, L, 320000], par(`${n} de ${total}`, 1100, SUAVE));
  const corpo = s.tipo === "capa"
    ? caixa(2, "Título", [M, 1900000, L, 2300000], par(s.titulo, 4400, TINTA, { negrito: true }), "b") + caixa(3, "Subtítulo", [M, 4350000, L, 700000], par(s.sub ?? "", 2000, SUAVE))
    : caixa(2, "Título", [M, 520000, L, 1100000], (s.sub ? par(s.sub, 1400, ACENTO, { negrito: true }) : "") + par(s.titulo, 3000, TINTA, { negrito: true }), "b")
      + caixa(3, "Conteúdo", [M, 1850000, L, 4300000], s.pontos.length ? s.pontos.map((p, i) => par(p, s.tipo === "numeros" ? 2600 : 2000, TINTA, { marca: s.tipo !== "numeros", negrito: s.tipo === "numeros", folga: i ? 1000 : 0 })).join("") : par("", 2000, TINTA)) + pe;
  return `${CAB}<p:sld ${NS}><p:cSld><p:spTree>${ARVORE}${faixa(8)}${corpo}</p:spTree></p:cSld><p:clrMapOvr><a:masterClrMapping/></p:clrMapOvr></p:sld>`;
}

const fonte = (nome: string) => `<a:${nome}><a:latin typeface="Arial"/><a:ea typeface=""/><a:cs typeface=""/></a:${nome}>`;
const cor = (nome: string, val: string) => `<a:${nome}><a:srgbClr val="${val}"/></a:${nome}>`;
const CHEIO = '<a:solidFill><a:schemeClr val="phClr"/></a:solidFill>', LINHA = `<a:ln w="9525">${CHEIO}</a:ln>`, EFEITO = "<a:effectStyle><a:effectLst/></a:effectStyle>";
const TEMA = `${CAB}<a:theme xmlns:a="http://schemas.openxmlformats.org/drawingml/2006/main" name="Zaeon"><a:themeElements><a:clrScheme name="Zaeon">${cor("dk1", TINTA)}${cor("lt1", "FFFFFF")}${cor("dk2", SUAVE)}${cor("lt2", "F3F5F7")}${cor("accent1", ACENTO)}${cor("accent2", "3B6FB6")}${cor("accent3", "7A5AA6")}${cor("accent4", "B8742A")}${cor("accent5", "3F8F5B")}${cor("accent6", "A64B5A")}${cor("hlink", ACENTO)}${cor("folHlink", SUAVE)}</a:clrScheme><a:fontScheme name="Zaeon">${fonte("majorFont")}${fonte("minorFont")}</a:fontScheme><a:fmtScheme name="Zaeon"><a:fillStyleLst>${CHEIO.repeat(3)}</a:fillStyleLst><a:lnStyleLst>${LINHA.repeat(3)}</a:lnStyleLst><a:effectStyleLst>${EFEITO.repeat(3)}</a:effectStyleLst><a:bgFillStyleLst>${CHEIO.repeat(3)}</a:bgFillStyleLst></a:fmtScheme></a:themeElements></a:theme>`;
const MESTRE = `${CAB}<p:sldMaster ${NS}><p:cSld><p:bg><p:bgPr><a:solidFill><a:srgbClr val="FFFFFF"/></a:solidFill><a:effectLst/></p:bgPr></p:bg><p:spTree>${ARVORE}</p:spTree></p:cSld><p:clrMap bg1="lt1" tx1="dk1" bg2="lt2" tx2="dk2" accent1="accent1" accent2="accent2" accent3="accent3" accent4="accent4" accent5="accent5" accent6="accent6" hlink="hlink" folHlink="folHlink"/><p:sldLayoutIdLst><p:sldLayoutId id="2147483649" r:id="rId1"/></p:sldLayoutIdLst></p:sldMaster>`;
const LEIAUTE = `${CAB}<p:sldLayout ${NS} type="blank" preserve="1"><p:cSld name="Em branco"><p:spTree>${ARVORE}</p:spTree></p:cSld><p:clrMapOvr><a:masterClrMapping/></p:clrMapOvr></p:sldLayout>`;

/** as partes do arquivo, pelo caminho dentro do ZIP */
export function partesDoPptx(slides: readonly Slide[], o: { titulo?: string } = {}): Record<string, string> {
  const n = slides.length, ct = (parte: string, tipo: string) => `<Override PartName="${parte}" ContentType="application/vnd.openxmlformats-officedocument.${tipo}+xml"/>`;
  const partes: Record<string, string> = {
    "[Content_Types].xml": `${CAB}<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/>${ct("/ppt/presentation.xml", "presentationml.presentation.main")}${ct("/ppt/slideMasters/slideMaster1.xml", "presentationml.slideMaster")}${ct("/ppt/slideLayouts/slideLayout1.xml", "presentationml.slideLayout")}${ct("/ppt/theme/theme1.xml", "theme")}${slides.map((_, i) => ct(`/ppt/slides/slide${i + 1}.xml`, "presentationml.slide")).join("")}<Override PartName="/docProps/core.xml" ContentType="application/vnd.openxmlformats-package.core-properties+xml"/></Types>`,
    "_rels/.rels": `${CAB}<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="${REL}/officeDocument" Target="ppt/presentation.xml"/><Relationship Id="rId2" Type="http://schemas.openxmlformats.org/package/2006/relationships/metadata/core-properties" Target="docProps/core.xml"/></Relationships>`,
    "docProps/core.xml": `${CAB}<cp:coreProperties xmlns:cp="http://schemas.openxmlformats.org/package/2006/metadata/core-properties" xmlns:dc="http://purl.org/dc/elements/1.1/"><dc:title>${x(o.titulo ?? slides[0]?.titulo ?? "Estudo")}</dc:title><dc:creator>Zaeon</dc:creator></cp:coreProperties>`,
    "ppt/presentation.xml": `${CAB}<p:presentation ${NS}><p:sldMasterIdLst><p:sldMasterId id="2147483648" r:id="rId1"/></p:sldMasterIdLst><p:sldIdLst>${slides.map((_, i) => `<p:sldId id="${256 + i}" r:id="rId${i + 3}"/>`).join("")}</p:sldIdLst><p:sldSz cx="${W}" cy="${H}"/><p:notesSz cx="6858000" cy="9144000"/></p:presentation>`,
    "ppt/_rels/presentation.xml.rels": rels([["rId1", "slideMaster", "slideMasters/slideMaster1.xml"], ["rId2", "theme", "theme/theme1.xml"], ...slides.map((_, i): [string, string, string] => [`rId${i + 3}`, "slide", `slides/slide${i + 1}.xml`])]),
    "ppt/theme/theme1.xml": TEMA,
    "ppt/slideMasters/slideMaster1.xml": MESTRE,
    "ppt/slideMasters/_rels/slideMaster1.xml.rels": rels([["rId1", "slideLayout", "../slideLayouts/slideLayout1.xml"], ["rId2", "theme", "../theme/theme1.xml"]]),
    "ppt/slideLayouts/slideLayout1.xml": LEIAUTE,
    "ppt/slideLayouts/_rels/slideLayout1.xml.rels": rels([["rId1", "slideMaster", "../slideMasters/slideMaster1.xml"]]),
  };
  slides.forEach((s, i) => { partes[`ppt/slides/slide${i + 1}.xml`] = slideEmXml(s, i + 1, n); partes[`ppt/slides/_rels/slide${i + 1}.xml.rels`] = rels([["rId1", "slideLayout", "../slideLayouts/slideLayout1.xml"]]); });
  return partes;
}
export const TIPO_PPTX = "application/vnd.openxmlformats-officedocument.presentationml.presentation";
export const nomeDosSlides = (titulo: string): string => nomeDoArquivo(`${titulo} slides`, "pptx");
/** fecha o PPTX; a lista de tipos vai primeiro no ZIP, como os leitores esperam */
export async function pptxBytes(slides: readonly Slide[], agora: number, o: { titulo?: string } = {}): Promise<Uint8Array> {
  const JSZip = (await import("jszip")).default, zip = new JSZip(), date = new Date(agora);
  for (const [caminho, xml] of Object.entries(partesDoPptx(slides, o))) zip.file(caminho, xml, { date });
  return zip.generateAsync({ type: "uint8array", compression: "DEFLATE", mimeType: TIPO_PPTX });
}
export async function pptxBlob(slides: readonly Slide[], agora: number, o: { titulo?: string } = {}): Promise<Blob> {
  const b = await pptxBytes(slides, agora, o);
  return new Blob([b.buffer.slice(b.byteOffset, b.byteOffset + b.byteLength) as ArrayBuffer], { type: TIPO_PPTX });
}
