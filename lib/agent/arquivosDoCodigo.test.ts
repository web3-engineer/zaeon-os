import { describe, expect, it, vi } from "vitest";
import { arquivoEhDe, bytesConferem, guardarArquivos, lerArquivo, limparGerados, marcaDoDonoDoArquivo, MAX_BYTES_DO_ARQUIVO } from "./arquivosDoCodigo-server";
import { mkdtempSync, readdirSync, rmSync, utimesSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { ID_DE_ARQUIVO, TIPO_DO_ARQUIVO, anexarArquivos, arquivoDoBlocoDeCodigo, blocoDoArquivo, enderecoDoArquivo, extensaoDoId, extensaoDoNome } from "@/lib/chat/arquivoDoCodigo";
import { readFileSync } from "node:fs";
import path from "node:path";

const ENV = { NEXTAUTH_SECRET: "segredo-de-teste-do-servidor" };
const ZIP = Buffer.concat([Buffer.from([0x50, 0x4b, 0x03, 0x04]), Buffer.alloc(40, 1)]), b64 = (b: Buffer | string) => Buffer.from(b).toString("base64");

describe("arquivos do código — guardar e entregar", () => {
  it("guarda só o que os bytes confirmam, com a marca do dono e a extensão no identificador", async () => {
    const disco = new Map<string, Buffer>(), gravar = vi.fn(async (id: string, ext: string, d: Buffer) => { disco.set(`${id}.${ext}`, d); });
    const refs = await guardarArquivos("ana", [
      { nome: "notas.xlsx", base64: b64(ZIP) }, { nome: "falso.xlsx", base64: b64("<html>oi</html>") }, { nome: "dados.csv", base64: b64("a,b\n1,2\n") },
      { nome: "binario.csv", base64: b64(Buffer.from([1, 0, 2])) }, { nome: "script.html", base64: b64("<script>1</script>") }, { nome: "sem-extensao", base64: b64("x") }, { nome: "rel.pdf", base64: b64("%PDF-1.7 ...") },
    ], { env: ENV, gravar });
    expect(refs.map((r) => r.nome)).toEqual(["notas.xlsx", "dados.csv", "rel.pdf"]);   // os inválidos ficam de fora
    for (const r of refs) { expect(r.id).toMatch(ID_DE_ARQUIVO); expect(arquivoEhDe(r.id, "ana", ENV)).toBe(true); expect(arquivoEhDe(r.id, "bia", ENV)).toBe(false); expect(arquivoEhDe(r.id, "ana", { NEXTAUTH_SECRET: "outro" })).toBe(false); }
    expect(extensaoDoId(refs[0].id)).toBe("xlsx"); expect(refs[0].id.slice(2, 22)).toBe(marcaDoDonoDoArquivo("ana", ENV));
    const ler = async (id: string, ext: string) => { const b = disco.get(`${id}.${ext}`); if (!b) throw new Error("não há"); return b; };
    expect((await lerArquivo(refs[0].id, "ana", { env: ENV, ler }))?.ext).toBe("xlsx"); expect(await lerArquivo(refs[0].id, "bia", { env: ENV, ler })).toBeNull();
    expect(await lerArquivo("aq" + "0".repeat(20) + "_" + "0".repeat(24) + "_exe", "ana", { env: ENV, ler })).toBeNull(); expect(await lerArquivo("../../etc/passwd", "ana", { env: ENV, ler })).toBeNull();
  });
  it("sem dono, sem segredo ou com o disco falhando: nada é guardado e o turno segue", async () => {
    const gravar = vi.fn(async () => { throw new Error("disco cheio"); }), um = [{ nome: "a.csv", base64: b64("a\n") }];
    expect(await guardarArquivos(undefined, um, { env: ENV, gravar })).toEqual([]); expect(await guardarArquivos("ana", um, { env: {}, gravar })).toEqual([]); expect(gravar).not.toHaveBeenCalled();
    expect(await guardarArquivos("ana", um, { env: ENV, gravar })).toEqual([]); expect(gravar).toHaveBeenCalledTimes(1);
  });
  it("o conteúdo tem de ser do tipo que o nome diz, e caber no teto", () => {
    expect(bytesConferem("docx", ZIP)).toBe(true); expect(bytesConferem("docx", Buffer.from("texto"))).toBe(false); expect(bytesConferem("pdf", Buffer.from("%PDF-1.4"))).toBe(true); expect(bytesConferem("pdf", ZIP)).toBe(false);
    expect(bytesConferem("txt", Buffer.from("olá, mundo"))).toBe(true); expect(bytesConferem("txt", Buffer.from([0xff, 0xfe, 0x00]))).toBe(false); expect(bytesConferem("txt", Buffer.alloc(0))).toBe(false);
    expect(bytesConferem("csv", Buffer.alloc(MAX_BYTES_DO_ARQUIVO + 1, 97))).toBe(false);
  });
});

describe("arquivos do código — o bloco na resposta e a rota", () => {
  const ID = "aq" + "a".repeat(20) + "_" + "b".repeat(24) + "_xlsx";
  it("o bloco vai e volta; identificador fora do formato e outra linguagem não viram botão", () => {
    const corpo = blocoDoArquivo({ id: ID, nome: "notas <b>.xlsx" }).split("\n")[1];
    expect(arquivoDoBlocoDeCodigo("arquivo-codigo", corpo)).toEqual({ id: ID, nome: "notas b.xlsx" }); expect(enderecoDoArquivo(ID)).toBe(`/api/ai/arquivo/${ID}`);
    for (const ruim of ['{"id":"../x"}', '{"id":"https://fora.exemplo.org/a.xlsx"}', "{", '{"nome":"a"}', JSON.stringify({ id: ID.replace("_xlsx", "_exe") })]) expect(arquivoDoBlocoDeCodigo("arquivo-codigo", ruim), ruim).toBeNull();
    expect(arquivoDoBlocoDeCodigo("json", corpo)).toBeNull(); expect(extensaoDoNome("a.XLSX")).toBe("xlsx"); expect(extensaoDoNome("a.html")).toBeNull(); expect(extensaoDoNome("a.svg")).toBeNull();
  });
  it("tira o bloco que o modelo escreveu e põe só os dos arquivos guardados, no fim do núcleo", () => {
    const forjado = "Veja:\n\n```arquivo-codigo\n{\"id\":\"" + ID + "\"}\n```\n\nfim";
    expect(anexarArquivos({ nucleo: forjado }, []).nucleo).toBe("Veja:\n\nfim");
    const com = anexarArquivos({ nucleo: "Pronto.", desenvolvimento: forjado }, [{ id: ID, nome: "n.xlsx" }, { id: "ruim", nome: "x" }]);
    expect(com.nucleo).toBe("Pronto.\n\n" + blocoDoArquivo({ id: ID, nome: "n.xlsx" })); expect(com.desenvolvimento).toBe("Veja:\n\nfim");
  });
  it("nenhum tipo entregue abre como página, e a rota confere a sessão, entrega como anexo e não deixa o navegador adivinhar o tipo", () => {
    for (const t of Object.values(TIPO_DO_ARQUIVO)) expect(t).not.toMatch(/html|svg|javascript|xml$/);
    const rota = readFileSync(path.resolve(__dirname, "../../app/api/ai/arquivo/[id]/route.ts"), "utf8");
    expect(rota).toContain('"Cache-Control": "private, no-store"'); expect(readFileSync(path.resolve(__dirname, "../../app/api/ai/figura/[id]/route.ts"), "utf8")).toContain('"Cache-Control": "private, no-store"');
    expect(rota).toContain("resolveUserId()"); expect(rota).toContain('status: 401'); expect(rota).toContain('"Content-Disposition": "attachment"'); expect(rota).toContain('"X-Content-Type-Options": "nosniff"'); expect(rota).toContain("sandbox");
  });
});

describe("arquivos do código — limpeza do que foi gerado", () => {
  it("apaga o que passou do prazo e, acima do teto, o mais antigo; nunca toca o que não é figura nem arquivo do código", async () => {
    const dir = mkdtempSync(path.join(tmpdir(), "gerados-")), agora = Date.now(), dia = 86_400_000;
    const nome = (p: string, n: number, fim: string) => `${p}${"a".repeat(20)}_${String(n).padStart(24, "0")}${fim}`;
    const por = (n: string, idadeEmDias: number, bytes = 10) => { writeFileSync(path.join(dir, n), Buffer.alloc(bytes, 97)); const t = (agora - idadeEmDias * dia) / 1000; utimesSync(path.join(dir, n), t, t); };
    por(nome("aq", 1, "_xlsx.xlsx"), 40); por(nome("fg", 2, ".png"), 31); por(nome("aq", 3, "_csv.csv"), 5, 600); por(nome("fg", 4, ".png"), 2, 600); por(nome("aq", 5, "_pdf.pdf"), 1, 600);
    por("podcast-do-studio.mp3", 400); por("aq-parecido.txt", 400);
    try {
      expect(await limparGerados({ dir, agora })).toBe(2);
      expect(readdirSync(dir).sort()).toEqual([nome("aq", 3, "_csv.csv"), nome("aq", 5, "_pdf.pdf"), "aq-parecido.txt", nome("fg", 4, ".png"), "podcast-do-studio.mp3"].sort());
      expect(await limparGerados({ dir, agora, maxBytes: 1300 })).toBe(1);   // 1800 bytes guardados, teto de 1300: sai o mais antigo
      expect(readdirSync(dir)).not.toContain(nome("aq", 3, "_csv.csv")); expect(readdirSync(dir)).toContain("podcast-do-studio.mp3");
      expect(await limparGerados({ dir: path.join(dir, "nao-existe") })).toBe(0);
    } finally { rmSync(dir, { recursive: true, force: true }); }
  });
});
