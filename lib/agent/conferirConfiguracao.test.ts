import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { conferenciaEmTexto, conferirConfiguracao, lerModelo, soNomes } from "./conferirConfiguracao";

const M = ["# ─── Banco ───", "# ──────────────", "# Endereço do banco. OBRIGATÓRIA em produção.", "BANCO_URL=", "BANCO_POOL=10", "# ───── Gateway — OBRIGATÓRIO: toda a IA sai por ele ─────", "GATEWAY_URL=http://localhost:4000", "# GATEWAY_RESERVA=", "", "# isto é prosa: NAO=e uma variavel de verdade", "# ─── Voz ───", "VOZ_URL=", "BANCO_URL=repetida"].join("\n");
describe("conferência de configuração", () => {
  it("lê o modelo: seção, obrigatória pelo comentário ou pelo título, comentada como opcional, prosa de fora", () => {
    expect(lerModelo(M)).toEqual([
      { nome: "BANCO_URL", secao: "Banco", obrigatoria: true, comentada: false, nota: "Endereço do banco. OBRIGATÓRIA em produção." },
      { nome: "BANCO_POOL", secao: "Banco", obrigatoria: false, comentada: false, nota: "" },
      { nome: "GATEWAY_URL", secao: "Gateway", obrigatoria: true, comentada: false, nota: "" },
      { nome: "GATEWAY_RESERVA", secao: "Gateway", obrigatoria: false, comentada: true, nota: "" },
      { nome: "VOZ_URL", secao: "Voz", obrigatoria: false, comentada: false, nota: "" },
    ]);
  });
  it("fica só com os nomes e avisa quando veio valor junto", () => {
    const falso = "se" + "gredo-de-prova";
    expect(soNomes(`BANCO_URL\nexport GATEWAY_URL=\n# nota\nVOZ_URL, BANCO_URL; minusculo`)).toEqual({ nomes: ["BANCO_URL", "GATEWAY_URL", "VOZ_URL"], tinhaValores: false });
    const r = soNomes(`BANCO_URL=${falso}\nVOZ_URL=`); expect(r).toEqual({ nomes: ["BANCO_URL", "VOZ_URL"], tinhaValores: true }); expect(JSON.stringify(r)).not.toContain(falso);
  });
  it("diz o que falta, separa obrigatória de opcional e sugere o nome certo para erro de digitação", () => {
    const m = lerModelo(M), c = conferirConfiguracao(m, ["BANCO_POOL", "GATWAY_URL", "MINHA_COISA"]);
    expect(c.definidas).toBe(1); expect(c.faltamObrigatorias.map((v) => v.nome)).toEqual(["BANCO_URL", "GATEWAY_URL"]); expect(c.faltamOpcionais).toEqual([{ secao: "Gateway", nomes: ["GATEWAY_RESERVA"] }, { secao: "Voz", nomes: ["VOZ_URL"] }]);
    expect(c.desconhecidas).toEqual([{ nome: "GATWAY_URL", parecida: "GATEWAY_URL" }, { nome: "MINHA_COISA", parecida: null }]);
    expect(conferenciaEmTexto(c, m.length)).toBe("1 de 5 variáveis do modelo estão definidas.\n\nFaltam, e o modelo marca como obrigatórias:\n- BANCO_URL (Banco): Endereço do banco. OBRIGATÓRIA em produção.\n- GATEWAY_URL (Gateway)\n\nNão estão no modelo:\n- GATWAY_URL (seria GATEWAY_URL?)\n- MINHA_COISA\n\nOpcionais ainda sem valor, por seção:\n- Gateway: GATEWAY_RESERVA\n- Voz: VOZ_URL\n");
    expect(conferirConfiguracao(m, m.map((v) => v.nome))).toMatchObject({ definidas: 5, faltamObrigatorias: [], faltamOpcionais: [], desconhecidas: [] });
  });
  it("lê o modelo de verdade do repositório", () => {
    const m = lerModelo(readFileSync(".env.example", "utf8")), nomes = m.map((v) => v.nome);
    expect(m.length).toBeGreaterThan(120); expect(nomes).toEqual(expect.arrayContaining(["DATABASE_URL", "MONGODB_URI", "NEXTAUTH_SECRET", "GATEWAY_URL"])); expect(m.find((v) => v.nome === "GATEWAY_URL")!.obrigatoria).toBe(true); expect(new Set(nomes).size).toBe(nomes.length);
  });
});
