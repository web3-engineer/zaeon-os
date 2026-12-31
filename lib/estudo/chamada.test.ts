import { beforeAll, describe, expect, it } from "vitest";
import { entrarPelaChamada, linkDaChamada, PAPEL_DA_CHAMADA, type ChamadaDb } from "./chamada";

const E = "a".repeat(24), DONO = "b".repeat(24), AMIGO = "c".repeat(24), OUTRO = "d".repeat(24);
beforeAll(() => { process.env.NEXTAUTH_SECRET ||= "segredo-de-teste"; });

function banco(estudos: { id: string; ownerId: string; titulo: string; conviteSalt?: string | null }[] = [{ id: E, ownerId: DONO, titulo: "Arduino na prática" }]) {
  const membros: { estudoId: string; userId: string; papel: string }[] = [];
  const db: ChamadaDb = {
    estudo: {
      findUnique: async ({ where }) => estudos.find((e) => e.id === where.id) ?? null,
      updateMany: async ({ where, data }) => { const e = estudos.find((x) => x.id === where.id && x.ownerId === where.ownerId); if (e) e.conviteSalt = data.conviteSalt; return { count: e ? 1 : 0 }; },
    },
    estudoMembro: {
      upsert: async ({ where, create }) => { const k = where.estudoId_userId; if (!membros.some((m) => m.estudoId === k.estudoId && m.userId === k.userId)) membros.push(create); },
    },
  };
  return { db, estudos, membros };
}
const token = (caminho: string) => decodeURIComponent(caminho.split("convite=")[1]!);

describe("o link de convite do estudo", () => {
  it("o dono recebe o link; pedir de novo dá um link do mesmo sal (o já mandado continua valendo)", async () => {
    const { db, estudos } = banco();
    const a = await linkDaChamada(db, E, DONO);
    if (!a.ok) throw new Error(a.reason);
    expect(a.caminho).toMatch(new RegExp(`^/chamada/${E}\\?convite=`));
    const sal = estudos[0]!.conviteSalt;
    expect(sal).toBeTruthy();
    await linkDaChamada(db, E, DONO);
    expect(estudos[0]!.conviteSalt).toBe(sal);
    expect((await entrarPelaChamada(db, E, token(a.caminho), AMIGO)).ok).toBe(true);
  });
  it("quem não é o dono não tira link (nem fica sabendo que o estudo existe)", async () => {
    const { db, estudos } = banco();
    expect(await linkDaChamada(db, E, AMIGO)).toEqual({ ok: false, reason: "not_found" });
    expect(await linkDaChamada(db, "f".repeat(24), DONO)).toEqual({ ok: false, reason: "not_found" });
    expect(await linkDaChamada(db, "x", DONO)).toEqual({ ok: false, reason: "invalid" });
    expect(estudos[0]!.conviteSalt).toBeUndefined();
  });
  it("quem abre o link entra como leitor, uma vez só; o dono não vira membro", async () => {
    const { db, membros } = banco();
    const a = await linkDaChamada(db, E, DONO); if (!a.ok) throw new Error();
    expect(await entrarPelaChamada(db, E, token(a.caminho), AMIGO)).toEqual({ ok: true, estudoId: E, titulo: "Arduino na prática" });
    await entrarPelaChamada(db, E, token(a.caminho), AMIGO);
    expect(await entrarPelaChamada(db, E, token(a.caminho), DONO)).toMatchObject({ ok: true });
    expect(membros).toEqual([{ estudoId: E, userId: AMIGO, papel: PAPEL_DA_CHAMADA }]);
  });
  it("trocar o link mata o antigo", async () => {
    const { db, membros } = banco();
    const velho = await linkDaChamada(db, E, DONO), novo = await linkDaChamada(db, E, DONO, { trocar: true });
    if (!velho.ok || !novo.ok) throw new Error();
    expect(await entrarPelaChamada(db, E, token(velho.caminho), AMIGO)).toEqual({ ok: false, reason: "not_found" });
    expect((await entrarPelaChamada(db, E, token(novo.caminho), AMIGO)).ok).toBe(true);
    expect(membros).toHaveLength(1);
  });
  it("link vencido, adulterado, de outro estudo ou lixo não entra", async () => {
    const outroEstudo = "e".repeat(24);
    const { db, membros } = banco([{ id: E, ownerId: DONO, titulo: "A" }, { id: outroEstudo, ownerId: OUTRO, titulo: "B" }]);
    const a = await linkDaChamada(db, E, DONO, { agora: Date.now() - 8 * 24 * 3600_000 }); if (!a.ok) throw new Error();
    expect((await entrarPelaChamada(db, E, token(a.caminho), AMIGO)).ok).toBe(false); // venceu (7 dias)
    const b = await linkDaChamada(db, E, DONO); if (!b.ok) throw new Error();
    const t = token(b.caminho);
    expect((await entrarPelaChamada(db, outroEstudo, t, AMIGO)).ok).toBe(false);
    expect((await entrarPelaChamada(db, E, `${t.slice(0, -3)}abc`, AMIGO)).ok).toBe(false);
    // trocar "leitor" por "editor" no conteúdo quebra a assinatura
    const [dados, mac] = t.split(".");
    const promovido = Buffer.from(JSON.stringify({ ...JSON.parse(Buffer.from(dados!, "base64url").toString()), p: "editor" })).toString("base64url");
    expect((await entrarPelaChamada(db, E, `${promovido}.${mac}`, AMIGO)).ok).toBe(false);
    for (const lixo of ["", "a.b", null, 42, "x".repeat(700)]) expect((await entrarPelaChamada(db, E, lixo, AMIGO)).ok).toBe(false);
    expect(membros).toHaveLength(0);
  });
});
