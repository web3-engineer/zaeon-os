/** #914: as regras das notificações do Perfil (lista, frases, selo, pop-up, resposta pela rota de cada tipo). */
import { describe, it, expect } from "vitest";
import {
  contadorDeNotificacoes, destinoDoAceite, montarNotificacoes, normalizarStatus, paraPopup, pedidoDeResposta,
  podarMostradas, rotuloAceitar, temHistorico, textoDaNotificacao, textoDoSelo, MAX_HISTORICO, type ConviteBruto,
} from "./central";

const P = (nome: string) => ({ id: nome.toLowerCase().padEnd(24, "0"), nome, avatar: null });
const bruto = (x: Partial<ConviteBruto> & Pick<ConviteBruto, "origem" | "id">): ConviteBruto =>
  ({ direcao: "recebido", status: "pendente", pessoa: P("Susan"), criadoEm: "2026-12-03T10:00:00Z", ...x });

describe("normalizarStatus", () => {
  it("amizade usa PENDING / ACCEPTED / REJECTED; os convites usam pendente / aceito / recusado", () => {
    expect(normalizarStatus("PENDING")).toBe("pendente");
    expect(normalizarStatus("ACCEPTED")).toBe("aceito");
    expect(normalizarStatus("REJECTED")).toBe("recusado");
    expect(normalizarStatus("aceito")).toBe("aceito");
    expect(normalizarStatus("recusado")).toBe("recusado");
    expect(normalizarStatus(undefined)).toBe("pendente");
    expect(normalizarStatus(42)).toBe("pendente");
  });
});

describe("textoDaNotificacao", () => {
  it("board recebido mostra o título e a permissão", () => {
    expect(textoDaNotificacao({ origem: "board", direcao: "recebido", status: "pendente", nome: "Susan", titulo: "Neurociência do sono", papel: "editor" }))
      .toBe("Susan convidou você para o board “Neurociência do sono” · pode editar");
    expect(textoDaNotificacao({ origem: "board", direcao: "recebido", status: "pendente", nome: "Susan", titulo: "X", papel: "leitor" }))
      .toBe("Susan convidou você para o board “X” · pode ver");
  });
  it("estudo recebido usa os nomes da sala (Leitor / Editor), não os do board", () => {
    expect(textoDaNotificacao({ origem: "sala", direcao: "recebido", status: "pendente", nome: "Susan", titulo: "Bio", papel: "leitor" }))
      .toBe("Susan convidou você para o estudo “Bio” · como leitor");
    expect(textoDaNotificacao({ origem: "sala", direcao: "recebido", status: "pendente", nome: "Susan", titulo: "Bio", papel: "editor" }))
      .toBe("Susan convidou você para o estudo “Bio” · como editor");
  });
  it("respostas aos seus convites de board e de estudo", () => {
    expect(textoDaNotificacao({ origem: "board", direcao: "enviado", status: "aceito", nome: "João", titulo: "Cálculo I" })).toBe("João entrou no board “Cálculo I”");
    expect(textoDaNotificacao({ origem: "sala", direcao: "enviado", status: "recusado", nome: "Ana", titulo: "Bio" })).toBe("Ana recusou o convite para o estudo “Bio”");
    expect(textoDaNotificacao({ origem: "sala", direcao: "recebido", status: "aceito", nome: "Ana", titulo: "Bio" })).toBe("Você entrou no estudo “Bio”");
  });
  it("amizade nas duas direções", () => {
    expect(textoDaNotificacao({ origem: "amizade", direcao: "recebido", status: "pendente", nome: "Rafael" })).toBe("Rafael quer ser seu amigo");
    expect(textoDaNotificacao({ origem: "amizade", direcao: "enviado", status: "aceito", nome: "Rafael" })).toBe("Rafael aceitou seu pedido de amizade");
  });
  it("Escritório usa as frases do sino de lá", () => {
    expect(textoDaNotificacao({ origem: "escritorio", direcao: "recebido", status: "pendente", nome: "Martinez" })).toBe("Martinez quer conversar com você");
    expect(textoDaNotificacao({ origem: "escritorio", direcao: "recebido", status: "pendente", nome: "Martinez", titulo: "Sala Zaeon" })).toBe("Martinez te convidou para “Sala Zaeon”");
  });
  it("sem nome nem título não quebra", () => {
    expect(textoDaNotificacao({ origem: "board", direcao: "recebido", status: "pendente", nome: "", titulo: null })).toBe("Alguém convidou você para o board “sem título”");
  });
});

describe("montarNotificacoes", () => {
  it("pendentes recebidos primeiro (mais novo antes), depois o histórico; enviados pendentes não entram", () => {
    const itens = montarNotificacoes([
      bruto({ origem: "amizade", id: "a1", status: "PENDING", criadoEm: "2026-12-03T09:00:00Z" }),
      bruto({ origem: "board", id: "b1", criadoEm: "2026-12-03T11:00:00Z", titulo: "T", papel: "editor", alvoId: "q1" }),
      bruto({ origem: "board", id: "b2", direcao: "enviado", status: "aceito", respondidoEm: "2026-12-03T12:00:00Z", titulo: "T2" }),
      bruto({ origem: "escritorio", id: "e1", direcao: "enviado", status: "pendente" }),
    ]);
    expect(itens.map((n) => n.chave)).toEqual(["board:b1", "amizade:a1", "board:b2"]);
    expect(itens[0].acao).toBe(true);
    expect(itens[2].acao).toBe(false);
    expect(itens[2].respondidoEm).toBe(+new Date("2026-12-03T12:00:00Z"));
  });
  it("o mesmo id em origens diferentes são duas notificações; repetido na mesma origem, uma só", () => {
    const itens = montarNotificacoes([bruto({ origem: "board", id: "x" }), bruto({ origem: "sala", id: "x" }), bruto({ origem: "board", id: "x" })]);
    expect(itens.map((n) => n.chave).sort()).toEqual(["board:x", "sala:x"]);
  });
  it("Limpar some com o histórico até limpoAte, nunca com os pendentes", () => {
    const limpo = +new Date("2026-12-03T12:00:00Z");
    const itens = montarNotificacoes([
      bruto({ origem: "board", id: "velho", direcao: "enviado", status: "aceito", respondidoEm: "2026-12-03T11:00:00Z" }),
      bruto({ origem: "board", id: "novo", direcao: "enviado", status: "aceito", respondidoEm: "2026-12-03T13:00:00Z" }),
      bruto({ origem: "amizade", id: "pend", status: "PENDING", criadoEm: "2026-12-01T00:00:00Z" }),
    ], limpo);
    expect(itens.map((n) => n.id)).toEqual(["pend", "novo"]);
  });
  it("o histórico para em MAX_HISTORICO", () => {
    const muitos = Array.from({ length: MAX_HISTORICO + 5 }, (_, i) => bruto({ origem: "board", id: `h${i}`, direcao: "enviado", status: "aceito", respondidoEm: new Date(Date.UTC(2026, 11, 1, 0, i)).toISOString() }));
    expect(montarNotificacoes(muitos)).toHaveLength(MAX_HISTORICO);
  });
  it("lixo do banco não quebra: sem id é ignorado, sem pessoa vira Alguém", () => {
    const itens = montarNotificacoes([{ origem: "board", id: "", direcao: "recebido", status: "pendente", pessoa: P("X") }, { origem: "board", id: "ok", direcao: "recebido", status: "pendente", pessoa: undefined as never }]);
    expect(itens).toHaveLength(1);
    expect(itens[0].pessoa.nome).toBe("Alguém");
  });
});

describe("selo", () => {
  const itens = montarNotificacoes([
    bruto({ origem: "amizade", id: "p", status: "PENDING" }),
    bruto({ origem: "board", id: "r1", direcao: "enviado", status: "aceito", respondidoEm: "2026-12-03T12:00:00Z" }),
    bruto({ origem: "amizade", id: "r2", direcao: "enviado", status: "ACCEPTED", respondidoEm: null }),
  ]);
  it("conta pendentes + respostas novas depois do visto", () => {
    expect(contadorDeNotificacoes(itens, +new Date("2026-12-03T11:00:00Z"))).toBe(2);
    expect(contadorDeNotificacoes(itens, +new Date("2026-12-03T13:00:00Z"))).toBe(1);
  });
  it("nunca abriu: só os pendentes (histórico velho não acende o selo)", () => {
    expect(contadorDeNotificacoes(itens, null)).toBe(1);
  });
  it("textoDoSelo para em 9+", () => {
    expect(textoDoSelo(3)).toBe("3");
    expect(textoDoSelo(10)).toBe("9+");
  });
  it("temHistorico", () => {
    expect(temHistorico(itens)).toBe(true);
    expect(temHistorico(itens.filter((n) => n.acao))).toBe(false);
  });
});

describe("pop-up", () => {
  const itens = montarNotificacoes([bruto({ origem: "board", id: "b" }), bruto({ origem: "amizade", id: "a", status: "PENDING" }), bruto({ origem: "board", id: "h", direcao: "enviado", status: "aceito" })]);
  it("abre só para pendentes recebidos que ainda não abriram pop-up", () => {
    expect(paraPopup(itens, new Set()).map((n) => n.chave)).toEqual(["board:b", "amizade:a"]);
    expect(paraPopup(itens, new Set(["board:b"])).map((n) => n.chave)).toEqual(["amizade:a"]);
  });
  it("podarMostradas guarda só as que ainda estão na lista", () => {
    expect(podarMostradas(["board:b", "board:sumiu", "board:b"], itens)).toEqual(["board:b"]);
  });
});

describe("resposta pela rota que cada tipo já tem", () => {
  it("amizade → PATCH /api/network/respond", () => {
    expect(pedidoDeResposta({ origem: "amizade", id: "r1" }, true)).toEqual({ url: "/api/network/respond", method: "PATCH", body: { requestId: "r1", status: "ACCEPTED" } });
    expect(pedidoDeResposta({ origem: "amizade", id: "r1" }, false).body).toEqual({ requestId: "r1", status: "REJECTED" });
  });
  it("Escritório, board e sala → POST na rota de cada um", () => {
    expect(pedidoDeResposta({ origem: "escritorio", id: "e" }, false)).toEqual({ url: "/api/canal/convites/e", method: "POST", body: { acao: "recusar" } });
    expect(pedidoDeResposta({ origem: "board", id: "b" }, true)).toEqual({ url: "/api/estudos/convites/b", method: "POST", body: { aceitar: true } });
    expect(pedidoDeResposta({ origem: "sala", id: "s" }, true)).toEqual({ url: "/api/estudo/convites/s", method: "POST", body: { aceitar: true } });
  });
  it("id estranho não escapa da rota", () => {
    expect(pedidoDeResposta({ origem: "board", id: "../x" }, true).url).toBe("/api/estudos/convites/..%2Fx");
  });
});

describe("Aceitar e abrir", () => {
  it("board abre pelo link que o board já entende", () => {
    expect(destinoDoAceite({ origem: "board", alvoId: "q1" })).toEqual({ tipo: "url", url: "/research-lab?tab=sala-de-estudos&board=q1" });
    expect(rotuloAceitar({ origem: "board", alvoId: "q1" })).toBe("Aceitar e abrir");
  });
  it("estudo abre a sala; Escritório abre a aba do Escritório", () => {
    expect(destinoDoAceite({ origem: "sala", alvoId: "s1" })).toEqual({ tipo: "estudo", estudoId: "s1" });
    expect(destinoDoAceite({ origem: "escritorio", alvoId: null })).toEqual({ tipo: "url", url: "/research-lab?tab=escritorio" });
  });
  it("amizade só aceita", () => {
    expect(destinoDoAceite({ origem: "amizade", alvoId: null })).toBeNull();
    expect(rotuloAceitar({ origem: "amizade", alvoId: null })).toBe("Aceitar");
  });
});
