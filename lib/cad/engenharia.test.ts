import { describe, expect, it } from "vitest";
import { chapaComFuros, conferirPerfil, folhaDeDesenho, perfilEmDxf } from "./perfil2d";
import { conferirRobo, posicoesNoPlano, prender, roboEmUrdf, type Robo } from "./robo";
import { MATERIAIS, calcularViga, propriedades } from "./viga";
import { grupoDe, lerTerraform, terraformEmMermaid } from "@/lib/docs/infraDiagrama";
import { lerSaidaDeTeste, vereditoTdd } from "@/lib/octa/tdd";

describe("perfil de corte", () => {
  const p = chapaComFuros({ nome: "Suporte <A>", largura: 120, altura: 80, raio: 5, espessura: 3, material: "aço", furos: [{ x: 15, y: 15, diametro: 6 }, { x: 105, y: 15, diametro: 6 }, { x: 60, y: 40, diametro: 20 }] });
  it("DXF com contorno e furos em camadas separadas", () => {
    const d = perfilEmDxf(p), l = d.split("\n");
    expect(l.slice(0, 2)).toEqual(["0", "SECTION"]); expect(l.slice(-3)).toEqual(["0", "EOF", ""]);
    expect(d.match(/^CIRCLE$/gm)).toHaveLength(3); expect(d.match(/^ARC$/gm)).toHaveLength(4); expect(d.match(/^LINE$/gm)).toHaveLength(4);
    expect(d).toContain("CONTORNO"); expect(d).toContain("CORTES");
    expect(d).toContain(["CIRCLE", "8", "CORTES", "10", "60", "20", "40", "40", "10"].join("\n"));
    expect(perfilEmDxf(chapaComFuros({ nome: "x", largura: 10, altura: 5 })).match(/^LINE$/gm)).toHaveLength(4);
  });
  it("confere furo fora, perto da borda e medida inválida", () => {
    expect(conferirPerfil(p)).toEqual([]);
    expect(conferirPerfil(chapaComFuros({ nome: "x", largura: 50, altura: 50, espessura: 3, furos: [{ x: 60, y: 10, diametro: 5 }, { x: 4, y: 25, diametro: 4 }, { x: 25, y: 25, diametro: 0 }] }))).toEqual(["O corte 1 sai da chapa.", "O corte 2 fica a 2 mm da borda, menos que a espessura (3 mm).", "O corte 3 tem medida inválida."]);
    expect(conferirPerfil(chapaComFuros({ nome: "x", largura: 10, altura: 10, raio: 6 }))).toEqual(["O contorno tem medida inválida."]);
  });
  it("folha de desenho com cotas, lista de furos, escala e legenda escapada", () => {
    const s = folhaDeDesenho(p, { autor: "Ana", data: "31/12/2026" });
    expect(s).toContain('viewBox="0 0 297 210"');
    expect(s).toContain(">120<"); expect(s).toContain(">80<");
    expect(s).toContain("Furos: 2× Ø6   1× Ø20");
    expect(s).toContain("Suporte &lt;A&gt;"); expect(s).toContain("Escala 1:1"); expect(s).toContain("Espessura: 3 mm");
    expect(folhaDeDesenho(chapaComFuros({ nome: "g", largura: 2000, altura: 1000 }))).toContain("Escala 1:10");
  });
});

describe("robô e mecanismo", () => {
  const braco: Robo = { nome: "braco", pecas: [{ nome: "base", caixa: [0.1, 0.1, 0.05], massa: 1 }, { nome: "ombro", caixa: [0.3, 0.04, 0.04], massa: 0.5, cor: [0.2, 0.6, 0.9] }, { nome: "mao" }],
    juntas: [{ nome: "j1", tipo: "giratoria", pai: "base", filho: "ombro", limite: { min: -1.57, max: 1.57 } }, { nome: "j2", tipo: "giratoria", pai: "ombro", filho: "mao", origem: [0.3, 0, 0], limite: { min: -1, max: 1 } }] };
  it("URDF válido com inércia, limites e nomes escapados", () => {
    expect(conferirRobo(braco)).toEqual([]);
    const u = roboEmUrdf(braco);
    expect(u.startsWith('<?xml version="1.0"?>\n<robot name="braco">')).toBe(true);
    expect(u.match(/<link /g)).toHaveLength(3); expect(u.match(/<joint /g)).toHaveLength(2);
    expect(u).toContain('<joint name="j1" type="revolute">'); expect(u).toContain('<limit lower="-1.57" upper="1.57"');
    expect(u).toContain('<box size="0.3 0.04 0.04"/>'); expect(u).toContain('<link name="mao"/>');
    expect(u).toContain(`izz="${Number((1 * (0.01 + 0.01) / 12).toFixed(6))}"`);
    expect(roboEmUrdf({ nome: 'a"b', pecas: [], juntas: [] })).toContain('name="a&quot;b"');
  });
  it("aponta junta solta, peça repetida, duas bases, ciclo e limite faltando", () => {
    expect(conferirRobo({ nome: "x", pecas: [{ nome: "a" }, { nome: "a" }, { nome: "b" }], juntas: [{ nome: "j", tipo: "giratoria", pai: "a", filho: "z" }] })).toEqual(["Peça repetida: a.", "A junta j liga a peça z, que não existe.", "A junta j precisa de limite.", "Há 2 peças soltas; só uma pode ser a base."]);
    expect(conferirRobo({ nome: "x", pecas: [{ nome: "a" }, { nome: "b" }], juntas: [{ nome: "j1", tipo: "fixa", pai: "a", filho: "b" }, { nome: "j2", tipo: "fixa", pai: "b", filho: "a" }] }).join(" ")).toContain("ciclo");
  });
  it("cinemática direta no plano, respeitando o limite", () => {
    const p = posicoesNoPlano(braco, { j1: 1.5, j2: 0 });
    expect(p.ombro).toMatchObject({ x: 0, y: 0 }); expect(p.ombro.angulo).toBeCloseTo(1.5);
    expect(p.mao.x).toBeCloseTo(0.3 * Math.cos(1.5), 6); expect(p.mao.y).toBeCloseTo(0.3 * Math.sin(1.5), 6);
    expect(posicoesNoPlano(braco, { j1: 99 }).ombro.angulo).toBe(1.57);
    expect(prender(braco.juntas[0], -9)).toBe(-1.57);
    const trilho: Robo = { nome: "t", pecas: [{ nome: "a" }, { nome: "b" }], juntas: [{ nome: "p", tipo: "prismatica", pai: "a", filho: "b", limite: { min: 0, max: 0.5 } }] };
    expect(posicoesNoPlano(trilho, { p: 0.2 }).b).toEqual({ x: 0.2, y: 0, angulo: 0 });
  });
});

describe("viga", () => {
  it("engastada com carga na ponta bate com a conta à mão", () => {
    const r = calcularViga({ apoio: "engastada", vao: 500, secao: { tipo: "retangular", largura: 20, altura: 10 }, carga: { tipo: "pontual", forca: 100 }, material: MATERIAIS.aco });
    if ("erro" in r) throw new Error(r.erro);
    expect(propriedades({ tipo: "retangular", largura: 20, altura: 10 })!.inercia).toBeCloseTo(1666.667, 2);
    expect(r.momento).toBe(50_000); expect(r.tensao).toBeCloseTo(150, 6); expect(r.seguranca).toBeCloseTo(250 / 150, 6);
    expect(r.flecha).toBeCloseTo(100 * 500 ** 3 / (3 * 200_000 * 1666.6667), 3);
    expect(r.onde).toBe("no engaste"); expect(r.leitura).toContain("não é análise por elementos finitos");
  });
  it("biapoiada, distribuída, tubo e os erros", () => {
    const r = calcularViga({ apoio: "biapoiada", vao: 1000, secao: { tipo: "circular", diametro: 20 }, carga: { tipo: "distribuida", porMm: 0.5 }, material: MATERIAIS.aluminio });
    if ("erro" in r) throw new Error(r.erro);
    expect(r.momento).toBe(62_500); expect(r.tensao).toBeCloseTo(62_500 * 10 / (Math.PI * 20 ** 4 / 64), 4);
    expect(propriedades({ tipo: "tubo", externo: 20, interno: 16 })!.area).toBeCloseTo(Math.PI * (400 - 256) / 4, 6);
    const fraca = calcularViga({ apoio: "engastada", vao: 300, secao: { tipo: "retangular", largura: 10, altura: 3 }, carga: { tipo: "pontual", forca: 50 }, material: MATERIAIS.pla });
    expect("erro" in fraca ? "" : fraca.leitura).toContain("escoa");
    expect(calcularViga({ apoio: "engastada", vao: 0, secao: { tipo: "circular", diametro: 5 }, carga: { tipo: "pontual", forca: 1 }, material: MATERIAIS.aco })).toEqual({ erro: "vão inválido" });
    expect(calcularViga({ apoio: "engastada", vao: 10, secao: { tipo: "tubo", externo: 5, interno: 6 }, carga: { tipo: "pontual", forca: 1 }, material: MATERIAIS.aco })).toEqual({ erro: "seção inválida" });
  });
});

describe("Terraform para diagrama", () => {
  const TF = `
# rede
resource "aws_vpc" "principal" { cidr_block = "10.0.0.0/16" }
resource "aws_subnet" "a" {
  vpc_id = aws_vpc.principal.id   // usa a vpc
  tags = { Nome = "aws_s3_bucket.fantasma }" }
}
data "aws_ami" "ubuntu" { most_recent = true }
resource "aws_instance" "web" {
  ami       = data.aws_ami.ubuntu.id
  subnet_id = aws_subnet.a.id
  # aws_s3_bucket.arquivos não conta, é comentário
}
resource "aws_s3_bucket" "arquivos" {}
module "banco" { source = "./banco"
  subnet = aws_subnet.a.id }
`;
  it("acha recursos, dados e módulos, e só as ligações de verdade", () => {
    const { recursos, ligacoes } = lerTerraform(TF);
    expect(recursos.map((r) => r.id)).toEqual(["aws_vpc.principal", "aws_subnet.a", "data.aws_ami.ubuntu", "aws_instance.web", "aws_s3_bucket.arquivos", "module.banco"]);
    expect(ligacoes).toEqual([{ de: "aws_subnet.a", para: "aws_vpc.principal" }, { de: "aws_instance.web", para: "data.aws_ami.ubuntu" }, { de: "aws_instance.web", para: "aws_subnet.a" }, { de: "module.banco", para: "aws_subnet.a" }]);
    expect(grupoDe("aws_instance")).toBe("Computação"); expect(grupoDe("aws_s3_bucket")).toBe("Armazenamento"); expect(grupoDe("random_id")).toBe("Outros");
  });
  it("monta o Mermaid agrupado, e avisa quando não há o que desenhar", () => {
    const r = terraformEmMermaid(TF); if ("erro" in r) throw new Error(r.erro);
    expect(r).toMatchObject({ recursos: 6, ligacoes: 4 });
    expect(r.mermaid.startsWith("flowchart LR")).toBe(true);
    expect(r.mermaid).toContain('subgraph Rede["Rede"]'); expect(r.mermaid).toContain('subgraph M_dulos["Módulos"]');
    expect(r.mermaid).toContain("aws_instance_web --> aws_subnet_a"); expect(r.mermaid).toContain('data_aws_ami_ubuntu(["ubuntu<br/>aws_ami (leitura)"])');
    expect(terraformEmMermaid("só um texto")).toEqual({ erro: "Não achei nenhum bloco resource, data ou module neste texto." });
  });
});

describe("evidência de teste primeiro", () => {
  it("lê a saída do vitest, jest, pytest e go", () => {
    expect(lerSaidaDeTeste(" Test Files  1 failed | 3 passed (4)\n      Tests  2 failed | 40 passed (42)")).toEqual({ passaram: 40, falharam: 2, cobertura: null });
    expect(lerSaidaDeTeste("      Tests  13 passed (13)\nAll files |   87.5 |")).toEqual({ passaram: 13, falharam: 0, cobertura: 87.5 });
    expect(lerSaidaDeTeste("Tests:       1 failed, 5 passed, 6 total")).toMatchObject({ passaram: 5, falharam: 1 });
    expect(lerSaidaDeTeste("===== 3 failed, 12 passed in 0.52s =====\nTOTAL   120   12   90%")).toEqual({ passaram: 12, falharam: 3, cobertura: 90 });
    expect(lerSaidaDeTeste("--- PASS: TestA (0.00s)\n--- FAIL: TestB (0.00s)\nFAIL\tx/y\t0.1s")).toMatchObject({ passaram: 1, falharam: 1 });
    expect(lerSaidaDeTeste("compilando...")).toBeNull();
  });
  it("só vale com vermelho por teste novo e verde por código", () => {
    const r = (p: number, f: number, c?: number) => ({ passaram: p, falharam: f, cobertura: c ?? null });
    const bom = vereditoTdd([{ quando: "1", mudou: "teste", rodada: r(10, 1) }, { quando: "2", mudou: "codigo", rodada: r(11, 0, 82) }, { quando: "3", mudou: "arrumacao", rodada: r(11, 0, 82) }], { coberturaMinima: 80 });
    expect(bom).toMatchObject({ fases: ["vermelho", "verde", "arrumado"], completo: true, cobertura: 82 });
    expect(bom.frase).toBe("Teste primeiro cumprido: vermelho, verde, arrumado, cobertura de 82%.");
    expect(vereditoTdd([{ quando: "1", mudou: "codigo", rodada: r(11, 0) }])).toMatchObject({ completo: false, fases: [], faltou: ["um teste novo falhando antes do código", "o teste passando depois de mexer no código"] });
    expect(vereditoTdd([{ quando: "1", mudou: "teste", rodada: r(10, 1) }, { quando: "2", mudou: "codigo", rodada: r(11, 0) }, { quando: "3", mudou: "arrumacao", rodada: r(10, 1) }]).faltou).toEqual(["os testes continuarem passando depois da arrumação"]);
    expect(vereditoTdd([{ quando: "1", mudou: "teste", rodada: r(10, 1) }, { quando: "2", mudou: "codigo", rodada: r(11, 0, 60) }], { coberturaMinima: 80 }).frase).toBe("Faltou: cobertura de 80% (está em 60%).");
  });
});
