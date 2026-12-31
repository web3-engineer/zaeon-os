/**
 * A PEÇA DÁ PARA FABRICAR? (PURO): confere as medidas críticas de uma peça contra as regras de bolso de quatro
 * processos (impressão 3D por filamento, chapa dobrada, usinagem e injeção de plástico) e diz o conserto de cada
 * problema. Complementa `lib/cad/fabricacao` (corte de chapa e tamanho/massa da impressão). Medidas em milímetros,
 * ângulos em graus. São VALORES DE REFERÊNCIA: cada oficina, máquina e material tem os seus; isto é triagem, não aceite.
 * Só confere o que foi preenchido.
 */
export type ProcessoDeFabricacao = "impressao" | "dobra" | "usinagem" | "injecao";
export type Estado = "ok" | "aviso" | "falha";
export type Campo = { id: string; rotulo: string; unidade: "mm" | "°" };
export type Item = { regra: string; estado: Estado; texto: string; conserto: string };
export type Medidas = Record<string, number | undefined>;

export const NOME_DO_PROCESSO: Record<ProcessoDeFabricacao, string> = { impressao: "Impressão 3D (filamento)", dobra: "Chapa dobrada", usinagem: "Usinagem (fresa e furo)", injecao: "Injeção de plástico" };
export const CAMPOS: Record<ProcessoDeFabricacao, Campo[]> = {
  impressao: [{ id: "bico", rotulo: "Diâmetro do bico", unidade: "mm" }, { id: "camada", rotulo: "Altura de camada", unidade: "mm" }, { id: "parede", rotulo: "Parede mais fina", unidade: "mm" }, { id: "furo", rotulo: "Menor furo", unidade: "mm" }, { id: "balanco", rotulo: "Balanço mais deitado (ângulo com a mesa)", unidade: "°" }, { id: "ponte", rotulo: "Maior vão sem apoio (ponte)", unidade: "mm" }, { id: "folga", rotulo: "Folga entre peças que encaixam", unidade: "mm" }],
  dobra: [{ id: "espessura", rotulo: "Espessura da chapa", unidade: "mm" }, { id: "raio", rotulo: "Raio interno da dobra", unidade: "mm" }, { id: "aba", rotulo: "Menor aba", unidade: "mm" }, { id: "furo", rotulo: "Menor furo", unidade: "mm" }, { id: "furoBorda", rotulo: "Furo até a borda (da beira do furo)", unidade: "mm" }, { id: "furoDobra", rotulo: "Furo até a linha de dobra (da beira do furo)", unidade: "mm" }],
  usinagem: [{ id: "raioCanto", rotulo: "Raio do canto interno", unidade: "mm" }, { id: "profBolso", rotulo: "Profundidade do bolso", unidade: "mm" }, { id: "largBolso", rotulo: "Largura do bolso", unidade: "mm" }, { id: "parede", rotulo: "Parede mais fina", unidade: "mm" }, { id: "furo", rotulo: "Diâmetro do furo", unidade: "mm" }, { id: "profFuro", rotulo: "Profundidade do furo", unidade: "mm" }],
  injecao: [{ id: "parede", rotulo: "Parede nominal", unidade: "mm" }, { id: "paredeGrossa", rotulo: "Parede mais grossa", unidade: "mm" }, { id: "nervura", rotulo: "Espessura da nervura", unidade: "mm" }, { id: "saida", rotulo: "Ângulo de saída das faces", unidade: "°" }, { id: "raio", rotulo: "Raio dos cantos internos", unidade: "mm" }],
};
const n = (x: number) => String(Math.round(x * 100) / 100).replace(".", ",");
const tem = (v: Medidas, ...ids: string[]) => ids.every((i) => typeof v[i] === "number" && Number.isFinite(v[i]) && (v[i] as number) > 0);
type Regra = { id: string; usa: string[]; ver: (v: Record<string, number>) => Omit<Item, "regra"> };
const it = (estado: Estado, texto: string, conserto = ""): Omit<Item, "regra"> => ({ estado, texto, conserto: estado === "ok" ? "" : conserto });
const minimo = (valor: number, falha: number, aviso: number, nome: string, conserto: string): Omit<Item, "regra"> => valor < falha ? it("falha", `${nome} de ${n(valor)} mm está abaixo do mínimo de ${n(falha)} mm.`, conserto) : valor < aviso ? it("aviso", `${nome} de ${n(valor)} mm passa do mínimo (${n(falha)} mm), mas fica abaixo do recomendado (${n(aviso)} mm).`, conserto) : it("ok", `${nome} de ${n(valor)} mm: dentro do recomendado (a partir de ${n(aviso)} mm).`);

const REGRAS: Record<ProcessoDeFabricacao, Regra[]> = {
  impressao: [
    { id: "camada", usa: ["bico", "camada"], ver: ({ bico, camada }) => camada > 0.8 * bico ? it("falha", `Camada de ${n(camada)} mm é mais alta que 80% do bico (${n(0.8 * bico)} mm): as camadas não grudam.`, `Use camada de até ${n(0.8 * bico)} mm ou um bico maior.`) : camada < 0.25 * bico ? it("aviso", `Camada de ${n(camada)} mm é menor que 25% do bico (${n(0.25 * bico)} mm): imprime, mas demora e pode entupir.`, `Suba para ${n(0.25 * bico)} mm ou mais.`) : it("ok", `Camada de ${n(camada)} mm: entre 25% e 80% do bico.`) },
    { id: "parede", usa: ["bico", "parede"], ver: ({ bico, parede }) => minimo(parede, bico, 2 * bico, "Parede", `Engrosse para ${n(2 * bico)} mm (duas passadas do bico) ou mais.`) },
    { id: "furo", usa: ["furo"], ver: ({ furo }) => minimo(furo, 1, 2, "Furo", "Furo pequeno fecha na impressão: desenhe com 0,2 a 0,4 mm a mais ou fure depois com broca.") },
    { id: "balanco", usa: ["balanco"], ver: ({ balanco }) => balanco < 30 ? it("falha", `Balanço a ${n(balanco)}° da mesa não se sustenta sem suporte.`, "Ponha suporte, gire a peça na mesa ou troque o balanço por um chanfro de 45°.") : balanco < 45 ? it("aviso", `Balanço a ${n(balanco)}° da mesa costuma sair com a face de baixo ruim.`, "Leve para 45° ou mais, ou aceite suporte nessa face.") : it("ok", `Balanço a ${n(balanco)}° da mesa: imprime sem suporte.`) },
    { id: "ponte", usa: ["ponte"], ver: ({ ponte }) => ponte > 60 ? it("falha", `Ponte de ${n(ponte)} mm cede no meio.`, "Ponha suporte, um pilar no meio ou troque o teto reto por um arco.") : ponte > 20 ? it("aviso", `Ponte de ${n(ponte)} mm sai, mas pode ceder um pouco.`, "Mantenha até 20 mm ou ligue a ventilação no máximo.") : it("ok", `Ponte de ${n(ponte)} mm: sai limpa.`) },
    { id: "folga", usa: ["folga"], ver: ({ folga }) => minimo(folga, 0.1, 0.2, "Folga de encaixe", "Use 0,2 mm para encaixe justo e 0,4 mm para peça que desliza.") },
  ],
  dobra: [
    { id: "raio", usa: ["espessura", "raio"], ver: ({ espessura, raio }) => minimo(raio, 0.5 * espessura, espessura, "Raio interno da dobra", `Use raio igual à espessura (${n(espessura)} mm) ou maior, para a chapa não trincar.`) },
    { id: "aba", usa: ["espessura", "aba"], ver: ({ espessura, aba, raio }) => { const m = 4 * espessura + (raio ?? espessura); return aba < m ? it("falha", `Aba de ${n(aba)} mm é curta para a matriz: o mínimo é ${n(m)} mm (4 espessuras mais o raio).`, `Alongue a aba para ${n(m)} mm ou mais, ou corte o excesso depois de dobrar.`) : it("ok", `Aba de ${n(aba)} mm: a matriz segura (mínimo ${n(m)} mm).`); } },
    { id: "furo", usa: ["espessura", "furo"], ver: ({ espessura, furo }) => furo < espessura ? it("aviso", `Furo de ${n(furo)} mm é menor que a espessura (${n(espessura)} mm): o punção quebra; no laser sai com rebarba.`, `Use furo de ${n(espessura)} mm ou maior, ou fure com broca depois.`) : it("ok", `Furo de ${n(furo)} mm: maior ou igual à espessura.`) },
    { id: "furoBorda", usa: ["espessura", "furoBorda"], ver: ({ espessura, furoBorda }) => minimo(furoBorda, espessura, 2 * espessura, "Distância do furo à borda", `Afaste para ${n(2 * espessura)} mm (duas espessuras) ou mais.`) },
    { id: "furoDobra", usa: ["espessura", "furoDobra"], ver: ({ espessura, furoDobra, raio }) => { const m = 2.5 * espessura + (raio ?? espessura); return furoDobra < m ? it("falha", `Furo a ${n(furoDobra)} mm da dobra ovaliza: o mínimo é ${n(m)} mm (2,5 espessuras mais o raio).`, `Afaste o furo para ${n(m)} mm ou mais, ou abra um alívio na linha de dobra.`) : it("ok", `Furo a ${n(furoDobra)} mm da dobra: não deforma (mínimo ${n(m)} mm).`); } },
  ],
  usinagem: [
    { id: "canto", usa: ["raioCanto", "profBolso"], ver: ({ raioCanto, profBolso }) => { const m = profBolso / 3; return raioCanto < profBolso / 8 ? it("falha", `Canto interno de raio ${n(raioCanto)} mm num bolso de ${n(profBolso)} mm pede fresa de ${n(2 * raioCanto)} mm com mais de 4 diâmetros de alcance.`, `Aumente o raio para ${n(m)} mm (um terço da profundidade) ou diminua a profundidade.`) : raioCanto < m ? it("aviso", `Canto interno de raio ${n(raioCanto)} mm é apertado para ${n(profBolso)} mm de profundidade: fresa longa, vibra e demora.`, `Leve o raio para ${n(m)} mm ou mais.`) : it("ok", `Canto interno de raio ${n(raioCanto)} mm: fresa comum alcança os ${n(profBolso)} mm.`); } },
    { id: "bolso", usa: ["profBolso", "largBolso"], ver: ({ profBolso, largBolso }) => profBolso > 6 * largBolso ? it("falha", `Bolso de ${n(profBolso)} mm por ${n(largBolso)} mm de largura é fundo demais (mais de 6 larguras).`, `Limite a ${n(4 * largBolso)} mm de profundidade ou alargue o bolso.`) : profBolso > 4 * largBolso ? it("aviso", `Bolso de ${n(profBolso)} mm passa de 4 larguras (${n(4 * largBolso)} mm): sai, com ferramenta especial.`, "Alargue o bolso ou divida a peça em duas.") : it("ok", `Bolso de ${n(profBolso)} mm: até 4 larguras.`) },
    { id: "parede", usa: ["parede"], ver: ({ parede }) => minimo(parede, 0.5, 0.8, "Parede", "Em metal use 0,8 mm ou mais; em plástico, 1,5 mm ou mais.") },
    { id: "furo", usa: ["furo", "profFuro"], ver: ({ furo, profFuro }) => profFuro > 10 * furo ? it("falha", `Furo de ${n(furo)} mm com ${n(profFuro)} mm de profundidade passa de 10 diâmetros.`, `Limite a ${n(10 * furo)} mm, aumente o diâmetro ou fure pelos dois lados.`) : profFuro > 4 * furo ? it("aviso", `Furo de ${n(furo)} mm com ${n(profFuro)} mm de profundidade passa de 4 diâmetros: pede broca longa e retirada de cavaco.`, `Se puder, fique em até ${n(4 * furo)} mm.`) : it("ok", `Furo de ${n(furo)} mm com ${n(profFuro)} mm: até 4 diâmetros.`) },
  ],
  injecao: [
    { id: "parede", usa: ["parede"], ver: ({ parede }) => parede < 0.8 ? it("falha", `Parede de ${n(parede)} mm não enche o molde na maioria dos plásticos.`, "Use de 1,5 a 3 mm.") : parede > 4 ? it("aviso", `Parede de ${n(parede)} mm é grossa: marca de chupagem e ciclo longo.`, "Fique em até 3 mm e ganhe rigidez com nervuras.") : it("ok", `Parede de ${n(parede)} mm: dentro da faixa usual (0,8 a 4 mm).`) },
    { id: "uniforme", usa: ["parede", "paredeGrossa"], ver: ({ parede, paredeGrossa }) => paredeGrossa > 1.5 * parede ? it("aviso", `A parede mais grossa (${n(paredeGrossa)} mm) passa de 1,5 vez a nominal (${n(parede)} mm): empena e chupa.`, `Esvazie a região grossa para ficar em até ${n(1.5 * parede)} mm, com transição suave.`) : it("ok", "Espessura de parede uniforme (até 1,5 vez a nominal).") },
    { id: "nervura", usa: ["parede", "nervura"], ver: ({ parede, nervura }) => nervura > 0.6 * parede ? it("aviso", `Nervura de ${n(nervura)} mm passa de 60% da parede (${n(0.6 * parede)} mm): marca a face do outro lado.`, `Afine a nervura para ${n(0.6 * parede)} mm ou menos.`) : it("ok", `Nervura de ${n(nervura)} mm: até 60% da parede.`) },
    { id: "saida", usa: ["saida"], ver: ({ saida }) => saida < 0.5 ? it("falha", `Ângulo de saída de ${n(saida)}° prende a peça no molde.`, "Dê 1° por face (2° ou mais em face texturizada).") : saida < 1 ? it("aviso", `Ângulo de saída de ${n(saida)}° é curto: risca a peça ao extrair.`, "Leve para 1° ou mais.") : it("ok", `Ângulo de saída de ${n(saida)}°: a peça solta do molde.`) },
    { id: "raio", usa: ["parede", "raio"], ver: ({ parede, raio }) => raio < 0.25 * parede ? it("aviso", `Canto interno de raio ${n(raio)} mm concentra tensão (menos de 25% da parede).`, `Arredonde com ${n(0.5 * parede)} mm (metade da parede).`) : it("ok", `Canto interno de raio ${n(raio)} mm: a partir de 25% da parede.`) },
  ],
};
export function conferirFabricabilidade(processo: ProcessoDeFabricacao, v: Medidas): Item[] {
  return REGRAS[processo].filter((r) => tem(v, ...r.usa)).map((r) => ({ regra: r.id, ...r.ver(v as Record<string, number>) }));
}
export function resumoDaFabricabilidade(itens: readonly Item[]): string {
  if (!itens.length) return "Preencha ao menos uma medida para conferir.";
  const f = itens.filter((i) => i.estado === "falha").length, a = itens.filter((i) => i.estado === "aviso").length, pl = (k: number, um: string, mais: string) => `${k} ${k === 1 ? um : mais}`;
  return `${pl(itens.length, "regra conferida", "regras conferidas")}: ${f ? pl(f, "impede", "impedem") + " a fabricação" : "nenhuma impede a fabricação"}${a ? `, ${pl(a, "pede atenção", "pedem atenção")}` : ""}.`;
}
export function fabricabilidadeEmTexto(processo: ProcessoDeFabricacao, itens: readonly Item[]): string {
  const marca: Record<Estado, string> = { ok: "ok", aviso: "atenção", falha: "impede" };
  return `${[`Fabricabilidade: ${NOME_DO_PROCESSO[processo]}`, resumoDaFabricabilidade(itens), "", ...itens.map((i) => `[${marca[i.estado]}] ${i.texto}${i.conserto ? ` Conserto: ${i.conserto}` : ""}`), "", "Valores de referência; confirme com a oficina."].join("\n").trim()}\n`;
}
