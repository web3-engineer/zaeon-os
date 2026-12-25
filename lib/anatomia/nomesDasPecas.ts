/**
 * lib/anatomia/nomesDasPecas — o nome em português da PEÇA tocada no 3D ("Left parietal bone" → "Osso parietal esquerdo")
 * e, para as que uma lição mais usa, uma frase do que ela é. PURO.
 * As peças do BodyParts3D têm nome em inglês. Os ossos, dentes, vértebras, costelas e falanges saem de regra; os órgãos e
 * as partes do encéfalo, de uma lista. O que não está aqui fica com o nome do atlas: nome em inglês é melhor que inventado.
 */
type G = "m" | "f";
/** nome em inglês, sem o lado → [português, gênero] */
const NOMES: Readonly<Record<string, readonly [string, G]>> = {
  // crânio e face
  "frontal bone": ["osso frontal", "m"], "parietal bone": ["osso parietal", "m"], "temporal bone": ["osso temporal", "m"],
  "occipital bone": ["osso occipital", "m"], "sphenoid bone": ["esfenoide", "m"], "ethmoid": ["etmoide", "m"],
  "maxilla": ["maxila", "f"], "mandible": ["mandíbula", "f"], "zygomatic bone": ["osso zigomático", "m"], "nasal bone": ["osso nasal", "m"],
  "lacrimal bone": ["osso lacrimal", "m"], "palatine bone": ["osso palatino", "m"], "vomer": ["vômer", "m"],
  "iliotibial tract": ["trato iliotibial", "m"], "rectus femoris": ["reto femoral", "m"], "vastus intermedius": ["vasto intermédio", "m"],
  "vastus lateralis": ["vasto lateral", "m"], "vastus medialis": ["vasto medial", "m"],
  "inferior nasal concha": ["concha nasal inferior", "f"], "hyoid bone": ["osso hioide", "m"],
  // tronco e membros
  "atlas": ["atlas (1ª vértebra cervical)", "m"], "axis": ["áxis (2ª vértebra cervical)", "m"], "sacrum": ["sacro", "m"],
  "intervertebral disk": ["disco intervertebral", "m"], "body of sternum": ["corpo do esterno", "m"], "manubrium": ["manúbrio do esterno", "m"],
  "xiphoid process": ["processo xifoide", "m"], "clavicle": ["clavícula", "f"], "scapula": ["escápula", "f"], "humerus": ["úmero", "m"],
  "radius": ["rádio", "m"], "ulna": ["ulna", "f"], "scaphoid": ["escafoide", "m"], "lunate": ["semilunar", "m"], "triquetral": ["piramidal", "m"],
  "pisiform": ["pisiforme", "m"], "trapezium": ["trapézio (osso)", "m"], "trapezoid": ["trapezoide", "m"], "capitate": ["capitato", "m"], "hamate": ["hamato", "m"],
  "hip bone": ["osso do quadril", "m"], "femur": ["fêmur", "m"], "patella": ["patela", "f"], "tibia": ["tíbia", "f"], "fibula": ["fíbula", "f"],
  "talus": ["tálus", "m"], "calcaneus": ["calcâneo", "m"], "cuboid bone": ["cuboide", "m"], "navicular bone of foot": ["navicular", "m"],
  "medial cuneiform bone": ["cuneiforme medial", "m"], "intermediate cuneiform bone": ["cuneiforme intermédio", "m"], "lateral cuneiform bone": ["cuneiforme lateral", "m"],
  "sesamoid bone of foot": ["osso sesamoide do pé", "m"],
  "thyroid cartilage": ["cartilagem tireóidea", "f"], "cricoid cartilage": ["cartilagem cricóidea", "f"], "arytenoid cartilage": ["cartilagem aritenóidea", "f"],
  // coração
  "wall of ventricle": ["parede do ventrículo", "f"], "wall of atrium": ["parede do átrio", "f"], "cavity of ventricle": ["cavidade do ventrículo", "f"],
  "cavity of atrium": ["cavidade do átrio", "f"], "anterior leaflet of mitral valve": ["folheto anterior da valva mitral", "m"],
  "posterior leaflet of mitral valve": ["folheto posterior da valva mitral", "m"], "anterior leaflet of tricuspid valve": ["folheto anterior da valva tricúspide", "m"],
  "posterior leaflet of tricuspid valve": ["folheto posterior da valva tricúspide", "m"], "septal leaflet of tricuspid valve": ["folheto septal da valva tricúspide", "m"],
  // encéfalo
  "cerebellum": ["cerebelo", "m"], "medulla oblongata": ["bulbo", "m"], "pons": ["ponte", "f"], "midbrain": ["mesencéfalo", "m"], "thalamus": ["tálamo", "m"],
  "hypothalamus": ["hipotálamo", "m"], "hippocampus": ["hipocampo", "m"], "amygdala": ["amígdala cerebral", "f"], "corpus callosum": ["corpo caloso", "m"],
  "insula": ["ínsula", "f"], "putamen": ["putâmen", "m"], "globus pallidus": ["globo pálido", "m"], "caudate nucleus": ["núcleo caudado", "m"],
  "internal capsule": ["cápsula interna", "f"], "occipital lobe": ["lobo occipital", "m"], "precentral gyrus": ["giro pré-central", "m"], "postcentral gyrus": ["giro pós-central", "m"],
  "superior frontal gyrus": ["giro frontal superior", "m"], "middle frontal gyrus": ["giro frontal médio", "m"], "inferior frontal gyrus": ["giro frontal inferior", "m"],
  "middle temporal gyrus": ["giro temporal médio", "m"], "inferior temporal gyrus": ["giro temporal inferior", "m"],
  "anterior part of superior temporal gyrus": ["giro temporal superior (parte anterior)", "m"], "posterior part of superior temporal gyrus": ["giro temporal superior (parte posterior)", "m"],
  "superior parietal lobule": ["lóbulo parietal superior", "m"], "angular gyrus": ["giro angular", "m"], "supramarginal gyrus": ["giro supramarginal", "m"],
  "cingulate gyrus": ["giro do cíngulo", "m"], "fusiform gyrus": ["giro fusiforme", "m"], "parahippocampal gyrus": ["giro para-hipocampal", "m"], "orbital gyrus": ["giro orbital", "m"],
  "white matter of cerebral hemisphere": ["substância branca do hemisfério", "f"], "optic nerve": ["nervo óptico", "m"], "optic chiasm": ["quiasma óptico", "m"], "optic tract": ["trato óptico", "m"],
  "fornix of forebrain": ["fórnix", "m"], "mammillary body": ["corpo mamilar", "m"], "peduncle of midbrain": ["pedúnculo cerebral", "m"],
  "superior colliculus": ["colículo superior", "m"], "inferior colliculus": ["colículo inferior", "m"], "habenula": ["habênula", "f"], "tentorium cerebelli": ["tenda do cerebelo", "f"],
  "central canal of spinal cord": ["canal central da medula espinhal", "m"], "cerebral aqueduct": ["aqueduto do mesencéfalo", "m"],
  "third ventricle": ["terceiro ventrículo", "m"], "fourth ventricle": ["quarto ventrículo", "m"], "lateral ventricle": ["ventrículo lateral", "m"],
  "pituitary gland": ["hipófise", "f"], "pineal body": ["glândula pineal", "f"], "adrenal gland": ["glândula suprarrenal", "f"],
  // olho
  "cornea": ["córnea", "f"], "iris": ["íris", "f"], "lens": ["cristalino", "m"], "sclera": ["esclera", "f"], "choroid": ["corioide", "f"], "vitreous body": ["corpo vítreo", "m"],
  "optic part of retina": ["retina", "f"], "lacrimal gland": ["glândula lacrimal", "f"],
  // órgãos
  "stomach": ["estômago", "m"], "esophagus": ["esôfago", "m"], "duodenum": ["duodeno", "m"], "ascending colon": ["colo ascendente", "m"], "transverse colon": ["colo transverso", "m"],
  "descending colon": ["colo descendente", "m"], "rectum": ["reto", "m"], "appendix": ["apêndice", "m"], "gallbladder": ["vesícula biliar", "f"], "pancreas": ["pâncreas", "m"], "tongue": ["língua", "f"],
  "trachea": ["traqueia", "f"], "main bronchus": ["brônquio principal", "m"], "epiglottis": ["epiglote", "f"], "kidney": ["rim", "m"], "ureter": ["ureter", "m"], "urethra": ["uretra", "f"],
  "urinary bladder": ["bexiga urinária", "f"], "spleen": ["baço", "m"], "prostate": ["próstata", "f"], "testis": ["testículo", "m"],
};

const ORDEM: Readonly<Record<string, number>> = { first: 1, second: 2, third: 3, fourth: 4, fifth: 5, sixth: 6, seventh: 7, eighth: 8, ninth: 9, tenth: 10, eleventh: 11, twelfth: 12 };
const REGIAO: Readonly<Record<string, string>> = { cervical: "cervical", thoracic: "torácica", lumbar: "lombar" };
const FALANGE: Readonly<Record<string, string>> = { proximal: "proximal", middle: "média", distal: "distal" };
const DEDO: Readonly<Record<string, string>> = { thumb: "polegar", "index finger": "indicador", "middle finger": "dedo médio", "ring finger": "anelar", "little finger": "dedo mínimo",
  "big toe": "hálux", "second toe": "2º dedo do pé", "third toe": "3º dedo do pé", "fourth toe": "4º dedo do pé", "little toe": "5º dedo do pé" };

/** o nome sem o lado e sem maiúscula */
const semLado = (nome: string): string => nome.toLowerCase().replace(/\b(left|right)\s+/g, "").trim();

function traduzir(base: string): readonly [string, G] | null {
  const direto = NOMES[base];
  if (direto) return direto;
  let m = base.match(/^(\w+) (cervical|thoracic|lumbar) vertebra$/);
  if (m && ORDEM[m[1]!]) return [`${ORDEM[m[1]!]}ª vértebra ${REGIAO[m[2]!]}`, "f"];
  if ((m = base.match(/^intervertebral disk of (.+)$/))) {
    const v = traduzir(m[1]!);
    return v ? [`disco abaixo ${v[1] === "f" ? "da" : "do"} ${v[0]}`, "m"] : null;
  }
  if ((m = base.match(/^(\w+) rib$/)) && ORDEM[m[1]!]) return [`${ORDEM[m[1]!]}ª costela`, "f"];
  if ((m = base.match(/^(\w+) costal cartilage$/)) && ORDEM[m[1]!]) return [`${ORDEM[m[1]!]}ª cartilagem costal`, "f"];
  if ((m = base.match(/^(\w+) (metacarpal|metatarsal) bone$/)) && ORDEM[m[1]!]) return [`${ORDEM[m[1]!]}º ${m[2] === "metacarpal" ? "metacarpal" : "metatarsal"}`, "m"];
  if ((m = base.match(/^(proximal|middle|distal) phalanx of (.+)$/)) && DEDO[m[2]!]) return [`falange ${FALANGE[m[1]!]} do ${DEDO[m[2]!]}`, "m"];
  if ((m = base.match(/^(upper|lower) (?:(central|lateral|first|second) )?secondary (incisor|canine|premolar|molar) tooth$/))) {
    const arcada = m[1] === "upper" ? "superior" : "inferior", qual = m[2], tipo = m[3];
    const nome = tipo === "canine" ? "canino" : tipo === "incisor" ? `incisivo ${qual === "central" ? "central" : "lateral"}` : `${qual === "first" ? "1º" : "2º"} ${tipo === "molar" ? "molar" : "pré-molar"}`;
    return [`${nome} ${arcada}`, "m"];
  }
  return null;
}

/** "Left parietal bone" → "Osso parietal esquerdo"; o que não sabemos traduzir fica como veio */
export function nomeDaPeca(nome: string): string {
  const t = traduzir(semLado(nome));
  if (!t) return nome;
  const lado = /\bleft\b/i.test(nome) ? "esquerd" : /\bright\b/i.test(nome) ? "direit" : "";
  const pt = `${t[0]}${lado ? ` ${lado}${t[1] === "f" ? "a" : "o"}` : ""}`;
  return pt[0]!.toUpperCase() + pt.slice(1);
}

/** o que é, em uma frase (os ossos do crânio e as regiões da coluna) */
const SOBRE: Readonly<Record<string, string>> = {
  "frontal bone": "Forma a testa e o teto das órbitas. Encontra os parietais na sutura coronal.",
  "parietal bone": "Forma o teto e os lados da caixa craniana. Os dois se encontram na sutura sagital.",
  "temporal bone": "Fica ao redor da orelha e guarda a audição e o equilíbrio. Articula com a mandíbula.",
  "occipital bone": "Forma a parte de trás e a base. O forame magno, a abertura dele, dá passagem à medula espinhal.",
  "sphenoid bone": "Fica no centro da base e toca todos os outros ossos do neurocrânio. A sela turca, nele, abriga a hipófise.",
  "ethmoid": "Fica entre as órbitas. A lâmina cribriforme dele deixa passar os nervos do olfato.",
  "maxilla": "Forma o maxilar superior, onde se prendem os dentes de cima, e parte do palato duro.",
  "mandible": "É o osso do queixo e, tirando os ossículos do ouvido, o único do crânio que se move livremente.",
  "zygomatic bone": "É a maçã do rosto. Forma a parte de fora da órbita.",
  "nasal bone": "Os dois formam a ponte do nariz. A ponta do nariz é cartilagem.",
  "lacrimal bone": "O menor osso da face. Fica no canto de dentro da órbita, por onde a lágrima escoa para o nariz.",
  "palatine bone": "Forma a parte de trás do palato duro, o céu da boca.",
  "vomer": "Forma a parte de baixo e de trás do septo que divide o nariz.",
  "inferior nasal concha": "Lâmina curva dentro do nariz que ajuda a aquecer e umedecer o ar.",
  "hyoid bone": "Osso em U no pescoço que sustenta a língua. Não se articula com nenhum outro osso.",
  "atlas": "A 1ª vértebra. Sustenta o crânio e permite o movimento de dizer “sim”.",
  "axis": "A 2ª vértebra. O dente dela é o eixo em que a cabeça gira para dizer “não”.",
  "sacrum": "Cinco vértebras fundidas. Liga a coluna aos ossos do quadril.",
};
export function sobreAPeca(nome: string): string | null {
  const b = semLado(nome);
  if (SOBRE[b]) return SOBRE[b]!;
  if (/ cervical vertebra$/.test(b)) return "Uma das 7 vértebras do pescoço: são as menores e as que mais se movem.";
  if (/ thoracic vertebra$/.test(b)) return "Uma das 12 vértebras do tórax: cada uma se articula com um par de costelas.";
  if (/ lumbar vertebra$/.test(b)) return "Uma das 5 vértebras lombares: são as maiores, porque carregam mais peso.";
  if (/^intervertebral disk/.test(b)) return "Amortecedor de fibrocartilagem entre duas vértebras.";
  if (/ tooth$/.test(b)) return "Dente permanente.";
  return null;
}

/** o nome do grupo na lista de partes: os 28 dentes viram uma linha só, e os dois lados do mesmo osso também */
export function grupoDaPeca(nome: string): string {
  const b = semLado(nome);
  if (/ tooth$/.test(b)) return "Dentes";
  const t = traduzir(b);
  return t ? t[0][0]!.toUpperCase() + t[0].slice(1) : nome;
}
