import { describe, expect, it } from "vitest";
import { juntar, lerFolha, separar } from "./pagina";
import { estadoDoCard, pecaCitada } from "./estado";
import { acharFicha, citadasNoTexto, ilustrarLigado } from "./metodo";
import { lerAviso } from "./ponte";
import { fichasDoAcervo, paginaDoAcervo } from "./acervo";
import { ehDadosDaIlustracao, type DadosDaIlustracao, type FichaDoAcervo } from "./tipos";

const DADOS = JSON.stringify({ parts: [{ id: "rind", name: "Córtex" }, { id: "core", name: "Pirâmides" }], labels: [{ text: "Filtra o sangue que chega" }], steps: [{ name: "Filtra", caption: "O córtex filtra.", zone: ["rind"] }] });
const PAGINA = `<!doctype html>\n<html lang="pt">\n<head>\n<title>O rim</title>\n</head>\n<body>\n  <canvas id="gl" width="1280" height="800" aria-label="Um rim"></canvas>\n  <header id="head"><h1>O rim</h1></header>\n  <p id="intro" class="abs">O rim filtra. Custa $& nada.</p>\n<script type="application/json" id="illustrate-data">${DADOS}</script>\n<script>motor()</script>\n</body>\n</html>`;

describe("a página em motor + folha", () => {
  it("separa e remonta igual, com a ponte no lugar", () => {
    const s = separar(PAGINA)!;
    expect(s.folha.titulo).toBe("O rim");
    expect(s.motor).not.toContain("Córtex");
    const p = juntar(s.motor, s.folha)!;
    expect(p).toContain(DADOS);
    expect(p).toContain("Custa $& nada.");
    expect(p.indexOf("__zaeonGL")).toBeLessThan(p.indexOf("motor()"));
    expect(p.indexOf("zaeon: 'ponte'")).toBeGreaterThan(p.indexOf("motor()"));
    expect(p).not.toContain("#timeline,#caption,#transport");
    expect(juntar(s.motor, s.folha, { palco: true })).toContain("#timeline,#caption,#transport");
  });
  it("o motor de dois desenhos do mesmo idioma é o mesmo", () => {
    const outra = PAGINA.replace(/O rim/g, "O dente").replace("Um rim", "Um dente").replace("Córtex", "Esmalte");
    expect(separar(outra)!.motor).toBe(separar(PAGINA)!.motor);
  });
  it("recusa o que não é página da skill e a folha que tenta sair do lugar", () => {
    expect(separar("<html><body>oi</body></html>")).toBeNull();
    const s = separar(PAGINA)!;
    expect(juntar(s.motor, { ...s.folha, dados: `{}</script><script>alert(1)</script>` })).toBeNull();
    expect(juntar(s.motor, { ...s.folha, cabeca: `<script>alert(1)</script>` })).toBeNull();
    expect(juntar(s.motor, { ...s.folha, titulo: "</title><script>" })).toBeNull();
    expect(juntar("<html>sem marcas</html>", s.folha)).toBeNull();
  });
  it("lê as peças, o que está escrito e as zonas dos passos", () => {
    const l = lerFolha(separar(PAGINA)!.folha)!;
    expect(l.pecas).toEqual([{ id: "rind", nome: "Córtex" }, { id: "core", nome: "Pirâmides" }]);
    expect(l.escrito).toContain("Filtra o sangue que chega");
    expect(l.passos).toEqual([["rind"]]);
  });
});

const RIM: DadosDaIlustracao = { chave: "rim", nome: "O rim", camadas: 4, pecas: [{ id: "rind", nome: "Córtex" }, { id: "core", nome: "Pirâmides" }, { id: "way-out", nome: "Pelve renal" }],
  momentos: [{ trecho: "pinga gota a gota na pelve renal", camada: 3, estado: { foco: "way-out", destaque: "nao-existe" } }, { pergunta: "Onde o sangue é filtrado?", estado: { foco: "rind", rotulos: true } }] };

describe("o estado do desenho em cada card", () => {
  it("abre fechado, na camada 0", () => {
    expect(estadoDoCard(RIM, { tipo: "texto", texto: "Cada rim é do tamanho de um punho." }, 0, 12)).toEqual({ camada: 0, estado: { fechado: true } });
  });
  it("no texto, vai para a peça citada e a camada sobe com a lição", () => {
    expect(estadoDoCard(RIM, { tipo: "texto", texto: "Os tubos atravessam as pirâmides e chegam ao córtex." }, 6, 12)).toEqual({ camada: 2, estado: { corte: 1, foco: "core" } });
    expect(estadoDoCard(RIM, { tipo: "texto", texto: "Nada de peça aqui." }, 11, 12)).toEqual({ camada: 3, estado: { corte: 1 } });
  });
  it("o momento do gerador vale, sem a peça que não existe", () => {
    expect(estadoDoCard(RIM, { tipo: "texto", texto: "A urina pinga gota a gota na pelve renal, o funil." }, 2, 12)).toEqual({ camada: 3, estado: { corte: 1, foco: "way-out" } });
  });
  it("pergunta nunca mostra nomes, nem quando o momento pede", () => {
    expect(estadoDoCard(RIM, { tipo: "pergunta", texto: "Qual parte recolhe a urina?" }, 5, 12).estado).toEqual({ corte: 1, rotulos: false });
    expect(estadoDoCard(RIM, { tipo: "pergunta", texto: "Onde o sangue é filtrado?" }, 5, 12).estado).toEqual({ corte: 1, foco: "rind", rotulos: false });
  });
  it("fora da lição mostra a camada mais rica, aberta", () => {
    expect(estadoDoCard(RIM, undefined, 0, 1)).toEqual({ camada: 3, estado: { corte: 1 } });
  });
  it("com uma camada só, fica nela", () => {
    expect(estadoDoCard({ ...RIM, camadas: 1 }, { tipo: "texto", texto: "x" }, 9, 10).camada).toBe(0);
  });
  it("a peça citada é a que aparece primeiro, por palavra inteira sem acento", () => {
    expect(pecaCitada("a PELVE RENAL fica depois do cortex", RIM.pecas)).toBe("way-out");
    expect(pecaCitada("sem nada", RIM.pecas)).toBeUndefined();
  });
});

const F = (chave: string, termo: string, nome: string, nomes: string[]): FichaDoAcervo => ({ chave, termo, nome, nomes, camadas: 1, pecas: [], escrito: "", motor: "abc123" });
const FICHAS = [F("rim", "kidney", "rim", ["rins", "néfron"]), F("rolamento", "ball bearing", "rolamento", ["rolamento de esferas"])];

describe("o método: o acervo e a lição", () => {
  it("acha as coisas de que a lição fala, o título valendo mais, e não confunde palavra parecida", () => {
    expect(citadasNoTexto(FICHAS, "Os rins filtram. Cada néfron filtra. O rim devolve água.", "Fisiologia")[0]).toMatchObject({ ficha: { chave: "rim" }, vezes: 3 });
    expect(citadasNoTexto(FICHAS, "texto qualquer", "O rolamento de esferas")[0]).toMatchObject({ ficha: { chave: "rolamento" } });
    expect(citadasNoTexto(FICHAS, "O primo ruim e os delfins não contam.", "Nada")).toEqual([]);
  });
  it("acha a ficha pelo termo em inglês ou pelo nome em português", () => {
    expect(acharFicha(FICHAS, "Kidney")?.chave).toBe("rim");
    expect(acharFicha(FICHAS, "bearing ball", "Rolamento de esferas")?.chave).toBe("rolamento");
    expect(acharFicha(FICHAS, "heart", "coração")).toBeUndefined();
  });
  it("nasce desligado", () => {
    expect(ilustrarLigado({})).toBe(false);
    expect(ilustrarLigado({ ESTUDO_ILUSTRAR: "1" })).toBe(true);
  });
});

describe("a ponte e os dados", () => {
  it("só aceita os avisos que a ponte manda", () => {
    expect(lerAviso({ zaeon: "pronta", vista: [1, 2] })).toBeTruthy();
    expect(lerAviso({ zaeon: "estado" })).toBeNull();
    expect(lerAviso("pronta")).toBeNull();
  });
  it("os dados do arquivo têm chave limpa e de 1 a 4 camadas", () => {
    expect(ehDadosDaIlustracao(RIM)).toBe(true);
    expect(ehDadosDaIlustracao({ ...RIM, chave: "../etc" })).toBe(false);
    expect(ehDadosDaIlustracao({ ...RIM, camadas: 9 })).toBe(false);
  });
});

describe("o acervo guardado", () => {
  it("toda ficha abre em todas as camadas e cada camada mantém as peças", () => {
    const fichas = fichasDoAcervo();
    expect(fichas.map((f) => f.chave)).toEqual(expect.arrayContaining(["rim", "rolamento"]));
    for (const f of fichas) for (let c = 0; c < f.camadas; c++) {
      const p = paginaDoAcervo(f.chave, c, { palco: true });
      expect(p, `${f.chave} c${c}`).toBeTruthy();
      expect(p!).toContain(`"id":"${f.pecas[0]!.id}"`.replace(/"/g, '"'));
    }
    expect(paginaDoAcervo("rim", 4)).toBeNull();
    expect(paginaDoAcervo("../indice", 0)).toBeNull();
  });
});
