import { describe, expect, it } from "vitest";
import { MAX_ENTRADAS, emTamanho, extensaoDe, lerIndiceDoZip, nomeLegivel, porExtensao, quandoDoZip } from "./zip";
import { leitorDe, zipDeTeste } from "./zipDeTeste";

const ler = (b: Uint8Array) => lerIndiceDoZip(b.length, leitorDe(b));
describe("índice de um ZIP", () => {
  it("lista nomes, tamanhos, pastas e data, e soma os totais, mesmo com comentário no fim", async () => {
    const r = await ler(zipDeTeste([{ nome: "dados/" , tam: 0, comp: 0 }, { nome: "dados/medição.csv", tam: 2048, comp: 512 }, { nome: "leia-me.txt", tam: 100, comp: 80 }], { comentario: "feito em casa" }));
    if (!r.ok) throw new Error(r.erro);
    expect(r.entradas).toEqual([
      { nome: "dados/", pasta: true, tamanho: 0, comprimido: 0, cifrado: false, quando: "2026-12-31 14:30" },
      { nome: "dados/medição.csv", pasta: false, tamanho: 2048, comprimido: 512, cifrado: false, quando: "2026-12-31 14:30" },
      { nome: "leia-me.txt", pasta: false, tamanho: 100, comprimido: 80, cifrado: false, quando: "2026-12-31 14:30" },
    ]);
    expect(r).toMatchObject({ declaradas: 3, cortado: false, tamanho: 2148, comprimido: 592, arquivos: 2, pastas: 1, avisos: [] });
    expect(porExtensao(r.entradas)).toEqual([{ ext: "csv", quantos: 1 }, { ext: "txt", quantos: 1 }]);
  });
  it("só pede o fim e a lista: o miolo de um arquivo grande não é lido", async () => {
    const b = zipDeTeste([{ nome: "a.bin" }], { enchimento: 300_000 }); const pedidos: [number, number][] = [];
    const r = await lerIndiceDoZip(b.length, async (a, z) => { pedidos.push([a, z]); return b.slice(a, z); });
    expect(r.ok).toBe(true); expect(pedidos.length).toBe(2);
    expect(pedidos.reduce((n, [a, z]) => n + (z - a), 0)).toBeLessThan(70_000);
  });
  it("avisa do que seria perigoso ao extrair: sobe de pasta, caminho absoluto, senha, nome repetido, compressão absurda", async () => {
    const r = await ler(zipDeTeste([{ nome: "../../etc/senha" }, { nome: "/raiz.txt" }, { nome: "C:\\Windows\\x.dll" }, { nome: "a.txt", marcas: 0x801 }, { nome: "a.txt" }, { nome: "bomba.bin", tam: 4_000_000_000, comp: 4000 }]));
    if (!r.ok) throw new Error(r.erro);
    expect(r.avisos.length).toBe(5);
    expect(r.avisos[0]).toContain("1 item tem “..”"); expect(r.avisos[1]).toContain("2 itens têm caminho absoluto");
    expect(r.avisos[2]).toContain("1 item está protegido por senha"); expect(r.avisos[3]).toContain("1 nome aparece mais de uma vez"); expect(r.avisos[4]).toContain("cresce 1000000 vezes");
    expect(r.entradas[3]!.cifrado).toBe(true);
    const bom = await ler(zipDeTeste([{ nome: "pasta..final/a..b.txt" }])); expect(bom.ok && bom.avisos).toEqual([]);
    // arquivo pequeno muito compressível (zeros) não é alarme
    const zeros = await ler(zipDeTeste([{ nome: "zeros.bin", tam: 200_000, comp: 211 }])); expect(zeros.ok && zeros.avisos).toEqual([]);
  });
  it("nome do ZIP não engana a tela: controle e inversão de direção saem, nome gigante é cortado, bytes que não são UTF-8 não quebram", async () => {
    expect(nomeLegivel(new TextEncoder().encode("fatura\u202Efdp.exe\n"))).toBe("fatura\uFFFDfdp.exe\uFFFD");
    expect(nomeLegivel(new Uint8Array([0x63, 0x61, 0x66, 0xe9]))).toBe("café");
    expect(nomeLegivel(new TextEncoder().encode("x".repeat(1000))).length).toBe(301);
  });
  it("o que não é ZIP, ou está cortado ou mentindo, é recusado em palavras, sem estourar", async () => {
    const e = async (b: Uint8Array) => { const r = await ler(b); return r.ok ? "" : r.erro; };
    expect(await e(new Uint8Array(5))).toContain("pequeno demais");
    expect(await e(new TextEncoder().encode("isto é só um texto comprido o bastante para passar do mínimo"))).toContain("não parece um ZIP");
    const bom = zipDeTeste([{ nome: "a.txt" }, { nome: "b.txt" }]);
    expect(await e(bom.slice(0, bom.length - 30))).toContain("não parece um ZIP");
    const fora = bom.slice(); fora[fora.length - 6] = 0xff; fora[fora.length - 5] = 0xff; fora[fora.length - 4] = 0x0f;   // posição da lista além do arquivo
    expect(await e(fora)).toContain("para fora do ZIP");
    const mente = await ler(zipDeTeste([{ nome: "a.txt" }], { declarar: 9 }));
    expect(mente.ok && mente.avisos[0]).toContain("diz ter 9 itens e só 1");
    const sujo = bom.slice(); sujo[10] = 0;   // estraga a assinatura do primeiro item
    const r = await ler(sujo); expect(r.ok && r.entradas.length).toBe(0); expect(r.ok && r.avisos[0]).toContain("danificada");
  });
  it("tamanhos do formato grande vêm do campo extra; e a lista para de crescer no teto", async () => {
    const extra = new Uint8Array([1, 0, 16, 0, 0, 0, 0, 0, 2, 0, 0, 0, 0, 0, 0, 0x80, 1, 0, 0, 0]);   // 8 GiB aberto, 6 GiB fechado
    const r = await ler(zipDeTeste([{ nome: "video.mkv", tam: 0xffffffff, comp: 0xffffffff, extra }]));
    expect(r.ok && r.entradas[0]).toMatchObject({ tamanho: 8 * 1024 ** 3, comprimido: 6 * 1024 ** 3 });
    const muitos = await ler(zipDeTeste(Array.from({ length: MAX_ENTRADAS + 7 }, (_, i) => ({ nome: `f${i}.txt` }))));
    expect(muitos.ok && [muitos.entradas.length, muitos.declaradas, muitos.cortado, muitos.arquivos]).toEqual([MAX_ENTRADAS, MAX_ENTRADAS + 7, true, MAX_ENTRADAS + 7]);
  });
  it("as contas pequenas: tamanho em palavras, extensão e data", () => {
    expect([0, 1023, 1024, 1536, 10 * 1024 ** 2, 3.5 * 1024 ** 3, -1, NaN].map(emTamanho)).toEqual(["0 B", "1023 B", "1,0 KB", "1,5 KB", "10 MB", "3,5 GB", "?", "?"]);
    expect(["a/b/Foto.JPG", ".gitignore", "sem", "fim.", "a.tar.gz"].map(extensaoDe)).toEqual(["jpg", "", "", "", "gz"]);
    expect(quandoDoZip(0, 0)).toBeNull(); expect(quandoDoZip((1 << 9) | (2 << 5) | 3, (25 << 11))).toBeNull(); expect(quandoDoZip((1 << 9) | (2 << 5) | 3, (9 << 11) | (5 << 5))).toBe("1981-02-03 09:05");
  });
});
