import { describe, expect, it } from "vitest";
import { CAMPOS, conferirFabricabilidade, fabricabilidadeEmTexto, resumoDaFabricabilidade } from "./fabricabilidade";

const est = (p: Parameters<typeof conferirFabricabilidade>[0], v: Record<string, number | undefined>) => conferirFabricabilidade(p, v).map((i) => `${i.regra}:${i.estado}`);
describe("a peça dá para fabricar?", () => {
  it("impressão: camada, parede, furo, balanço, ponte e folga, só o que foi preenchido", () => {
    expect(est("impressao", { bico: 0.4, camada: 0.2, parede: 1.2, furo: 3, balanco: 50, ponte: 15, folga: 0.3 })).toEqual(["camada:ok", "parede:ok", "furo:ok", "balanco:ok", "ponte:ok", "folga:ok"]);
    expect(est("impressao", { bico: 0.4, camada: 0.36, parede: 0.3, furo: 1.5, balanco: 20, ponte: 80, folga: 0.15 })).toEqual(["camada:falha", "parede:falha", "furo:aviso", "balanco:falha", "ponte:falha", "folga:aviso"]);
    expect(est("impressao", { parede: 0.3, balanco: 40 })).toEqual(["balanco:aviso"]);   // parede precisa do bico; sem ele, não confere
    const p = conferirFabricabilidade("impressao", { bico: 0.4, parede: 0.6 })[0];
    expect(p).toEqual({ regra: "parede", estado: "aviso", texto: "Parede de 0,6 mm passa do mínimo (0,4 mm), mas fica abaixo do recomendado (0,8 mm).", conserto: "Engrosse para 0,8 mm (duas passadas do bico) ou mais." });
  });
  it("chapa dobrada: raio, aba, furo e distâncias em função da espessura e do raio", () => {
    expect(est("dobra", { espessura: 2, raio: 2, aba: 10, furo: 3, furoBorda: 5, furoDobra: 7 })).toEqual(["raio:ok", "aba:ok", "furo:ok", "furoBorda:ok", "furoDobra:ok"]);
    expect(est("dobra", { espessura: 2, raio: 0.5, aba: 6, furo: 1, furoBorda: 3, furoDobra: 4 })).toEqual(["raio:falha", "aba:falha", "furo:aviso", "furoBorda:aviso", "furoDobra:falha"]);
    expect(conferirFabricabilidade("dobra", { espessura: 3, furoDobra: 8 })[0].texto).toBe("Furo a 8 mm da dobra ovaliza: o mínimo é 10,5 mm (2,5 espessuras mais o raio).");   // sem raio, usa a espessura
  });
  it("usinagem e injeção: canto, bolso, furo fundo, parede, nervura e ângulo de saída", () => {
    expect(est("usinagem", { raioCanto: 1, profBolso: 12, largBolso: 2.5, parede: 0.6, furo: 3, profFuro: 20 })).toEqual(["canto:falha", "bolso:aviso", "parede:aviso", "furo:aviso"]);
    expect(est("usinagem", { raioCanto: 4, profBolso: 12, largBolso: 10, parede: 2, furo: 6, profFuro: 20 })).toEqual(["canto:ok", "bolso:ok", "parede:ok", "furo:ok"]);
    expect(est("injecao", { parede: 2, paredeGrossa: 4, nervura: 1.5, saida: 0.3, raio: 0.2 })).toEqual(["parede:ok", "uniforme:aviso", "nervura:aviso", "saida:falha", "raio:aviso"]);
    expect(est("injecao", { parede: 2, paredeGrossa: 2.5, nervura: 1, saida: 1.5, raio: 1 })).toEqual(["parede:ok", "uniforme:ok", "nervura:ok", "saida:ok", "raio:ok"]);
  });
  it("resume, escreve o texto com o conserto, ignora zero, negativo e não número, e cada processo tem os seus campos", () => {
    const i = conferirFabricabilidade("impressao", { bico: 0.4, parede: 0.3, furo: 1.5, ponte: 10 });
    expect(resumoDaFabricabilidade(i)).toBe("3 regras conferidas: 1 impede a fabricação, 1 pede atenção."); expect(resumoDaFabricabilidade([])).toBe("Preencha ao menos uma medida para conferir.");
    expect(resumoDaFabricabilidade(conferirFabricabilidade("impressao", { ponte: 10 }))).toBe("1 regra conferida: nenhuma impede a fabricação.");
    expect(fabricabilidadeEmTexto("impressao", i)).toBe("Fabricabilidade: Impressão 3D (filamento)\n3 regras conferidas: 1 impede a fabricação, 1 pede atenção.\n\n[impede] Parede de 0,3 mm está abaixo do mínimo de 0,4 mm. Conserto: Engrosse para 0,8 mm (duas passadas do bico) ou mais.\n[atenção] Furo de 1,5 mm passa do mínimo (1 mm), mas fica abaixo do recomendado (2 mm). Conserto: Furo pequeno fecha na impressão: desenhe com 0,2 a 0,4 mm a mais ou fure depois com broca.\n[ok] Ponte de 10 mm: sai limpa.\n\nValores de referência; confirme com a oficina.\n");
    expect(conferirFabricabilidade("impressao", { bico: 0, parede: -1, furo: Number.NaN, ponte: undefined })).toEqual([]);
    expect(Object.values(CAMPOS).map((c) => c.length)).toEqual([7, 6, 6, 5]);
  });
});
