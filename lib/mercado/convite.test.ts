/** P5 enxuto · ao concluir uma trilha da Zaeon, o Examiner convida: publicar com selo → virar curso à venda. */
import { describe, it, expect, vi, afterEach } from "vitest";
import { convidarAposTrilha } from "./convite";

afterEach(() => vi.unstubAllEnvs());
const ligar = () => { for (const k of ["MARKETPLACE_DEVNET", "QUEST_PROVA", "PUBLICAR_VERIFICADO", "MENSAGENS"]) vi.stubEnv(k, "1"); };

describe("convidarAposTrilha", () => {
  it("trilha concluída → UMA mensagem no chat do Examiner, com o nome da trilha", async () => {
    ligar();
    const falar = vi.fn(async () => {}), abrirDm = vi.fn(async () => ({ canalId: "k", criado: false }));
    await convidarAposTrilha("u", "solana-basico", { falar, abrirDm });
    expect(abrirDm).toHaveBeenCalledWith("u");
    expect(falar).toHaveBeenCalledTimes(1);
    expect((falar.mock.calls[0] as any)[0]).toBe("k");
    expect((falar.mock.calls[0] as any)[1]).toMatch(/Solana Blockchain Basics.*Publicar com selo.*curso/s);
  });
  it("marketplace desligado, curso de autor ou curso do estudo → nada", async () => {
    const falar = vi.fn(async () => {}), abrirDm = vi.fn(async () => ({ canalId: "k", criado: false }));
    await convidarAposTrilha("u", "solana-basico", { falar, abrirDm });
    ligar();
    await convidarAposTrilha("u", "autor:abc", { falar, abrirDm });
    await convidarAposTrilha("u", `estudo:${"c".repeat(24)}`, { falar, abrirDm });
    expect(falar).not.toHaveBeenCalled();
  });
});
