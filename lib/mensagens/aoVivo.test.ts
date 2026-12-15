/**
 * #978 PR 2 (item 13): "chegou mensagem para você" — quem recebe o aviso e como ele sai.
 */
import { describe, it, expect, vi } from "vitest";
import { canalDaPessoa, quemAvisar, userIdDoCanalDaPessoa, EV_CHEGOU } from "./aoVivo";
import { avisarQueChegou } from "./aoVivo.server";

const A = "a".repeat(24), B = "b".repeat(24), C = "c".repeat(24);

describe("aoVivo", () => {
  it("avisa o dono, os membros e o outro lado da conversa privada — sem repetir e sem quem escreveu", () => {
    expect(quemAvisar({ ownerId: A, membros: [B, C, B], dmCom: null }, B)).toEqual([A, C]);
    expect(quemAvisar({ ownerId: A, membros: [], dmCom: B }, A)).toEqual([B]);
    // resposta de agente: avisa todo mundo
    expect(quemAvisar({ ownerId: A, membros: [], dmCom: null }, null)).toEqual([A]);
    // id que não é de usuário não vira canal
    expect(quemAvisar({ ownerId: A, membros: ["lixo"], dmCom: null }, null)).toEqual([A]);
  });
  it("nome do canal de cada pessoa, ida e volta", () => {
    expect(canalDaPessoa(A)).toBe(`private-mensagens-${A}`);
    expect(userIdDoCanalDaPessoa(canalDaPessoa(A))).toBe(A);
    expect(userIdDoCanalDaPessoa(`private-canal-${A}`)).toBeNull();
    expect(userIdDoCanalDaPessoa("private-mensagens-123")).toBeNull();
  });
  it("manda só o id da conversa (nada do texto), para os canais de quem recebe", async () => {
    const disparar = vi.fn(async () => undefined);
    await avisarQueChegou({ id: "k1", ownerId: A, membros: [B], dmCom: null }, A, disparar);
    expect(disparar).toHaveBeenCalledWith([canalDaPessoa(B)], EV_CHEGOU, { canalId: "k1" });
  });
  it("grupo grande: no máximo 100 canais por envio; erro do Pusher não derruba nada", async () => {
    const membros = Array.from({ length: 150 }, (_, i) => i.toString(16).padStart(24, "e"));
    const disparar = vi.fn(async (canais: string[]) => { if (canais.length === 100) throw new Error("caiu"); });
    const erro = vi.spyOn(console, "error").mockImplementation(() => undefined);
    await expect(avisarQueChegou({ id: "k2", ownerId: A, membros, dmCom: null }, null, disparar)).resolves.toBeUndefined();
    expect(disparar.mock.calls.map((c) => (c[0] as string[]).length)).toEqual([100, 51]);
    erro.mockRestore();
  });
});
