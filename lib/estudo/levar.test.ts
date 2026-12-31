import { describe, expect, it } from "vitest";
import { agendaDeRevisao, agendaEmIcs, bancoDePerguntas, cartoesAnki, estudoEmMarkdown, lerDiagnostico, notaDaLicao, paraRever, perguntasDoDiagnostico } from "./levar";
import { chaveDaPergunta } from "./resultado";
import { passosDaLicao } from "./passos";
import { ESTUDO_EXATAS as ESTUDO_EXEMPLO } from "./exemploExatas";
import type { Arquivo, NoEstudo } from "./tipos";

const arvore = ESTUDO_EXEMPLO.arvore as NoEstudo[];
const todas = arvore.flatMap((m) => m.filhos.filter((l) => l.tipo === "licao"));
const arquivosDa = (id: string): Arquivo[] => (ESTUDO_EXEMPLO.arquivos as unknown as Arquivo[]).filter((a) => a.noId === id);

describe("levar o estudo para fora", () => {
  const banco = bancoDePerguntas(arvore, arquivosDa);
  it("o banco traz as perguntas do estudo com fase e lição, e sabe o que vale rever", () => {
    expect(banco.length).toBeGreaterThan(0);
    const p = banco[0];
    expect(p.numero).toMatch(/^\d+\.\d+$/);
    expect(todas.some((l) => l.id === p.licaoId && l.titulo === p.licao)).toBe(true);
    const comErro = bancoDePerguntas(arvore, arquivosDa, { [p.licaoId]: { vistos: 1, total: 1, seg: 10, resp: { [chaveDaPergunta(p.q.pergunta)]: 2 } } });
    expect(paraRever(comErro).map((x) => x.q.pergunta)).toEqual([p.q.pergunta]);
    expect(paraRever(banco)).toEqual([]);
  });
  it("cartões para o Anki: cabeçalho de importação e uma linha por pergunta, sem tab nem quebra dentro do campo", () => {
    const t = cartoesAnki("Meu Estudo: Crânio!", [{ ...banco[0], q: { pergunta: "O que\té\nisto?", opcoes: ["A", "B certa"], certa: 1, porque: "Porque sim" }, licao: "Ossos do crânio" }]);
    expect(t).toBe("#separator:tab\n#html:false\n#tags column:3\nO que é isto?\tB certa. Porque sim\tmeu-estudo-cranio ossos-do-cranio\n");
    expect(cartoesAnki("x", banco).split("\n").length).toBe(banco.length + 4);
  });
  it("agenda: só lição feita, a frágil volta mais cedo, e o calendário é um .ics válido", () => {
    const hoje = Date.UTC(2027, 0, 10, 15);
    const rs = agendaDeRevisao([
      { id: "a", titulo: "Firme", feita: true, perguntas: [{ pergunta: "p", erros: 0 }] },
      { id: "b", titulo: "Frágil", feita: true, perguntas: [{ pergunta: "p", erros: 2 }] },
      { id: "c", titulo: "Não feita", feita: false, perguntas: [] },
    ], hoje);
    expect(rs.filter((r) => r.licaoId === "a").map((r) => r.dia)).toEqual(["2027-01-12", "2027-01-17", "2027-01-26", "2027-02-14"]);
    expect(rs.filter((r) => r.licaoId === "b").map((r) => r.dia)).toEqual(["2027-01-11", "2027-01-13", "2027-01-17", "2027-01-26"]);
    expect(rs.some((r) => r.licaoId === "c")).toBe(false);
    const ics = agendaEmIcs("Crânio, face", rs.slice(0, 1), hoje);
    expect(ics).toContain("BEGIN:VCALENDAR\r\nVERSION:2.0");
    expect(ics).toContain("DTSTART;VALUE=DATE:20270111\r\nDTEND;VALUE=DATE:20270112\r\nSUMMARY:Rever: Frágil");
    expect(ics).toContain("DESCRIPTION:Crânio\\, face. Revisão 1 de 4.");
    expect(ics.trimEnd().endsWith("END:VCALENDAR")).toBe(true);
  });
});

describe("diagnóstico e nota da lição", () => {
  const ordem = ["a", "b", "c", "d"].map((id) => ({ id, titulo: `Lição ${id.toUpperCase()}` }));
  it("as perguntas do diagnóstico: uma por lição, espalhadas", () => {
    const b = Array.from({ length: 9 }, (_, i) => ({ licaoId: `l${i}`, numero: "1.1", licao: "", fase: "", q: { pergunta: `p${i}`, opcoes: ["x"], certa: 0 } }));
    expect(perguntasDoDiagnostico([...b, { ...b[0], q: { ...b[0].q, pergunta: "outra da mesma lição" } }], 5).map((p) => p.licaoId)).toEqual(["l0", "l2", "l4", "l6", "l8"]);
    expect(perguntasDoDiagnostico(b.slice(0, 3), 5)).toHaveLength(3);
  });
  it("começa na primeira lição que não está firme; errar com certeza é engano", () => {
    const d = lerDiagnostico(ordem, [{ licaoId: "a", acertou: true, confianca: 3 }, { licaoId: "b", acertou: true, confianca: 1 }, { licaoId: "c", acertou: false, confianca: 3 }]);
    expect(d).toMatchObject({ comecarEm: "b", firmes: ["a"], frageis: ["b"], enganos: ["c"] });
    expect(d.frase).toBe("Comece por “Lição B”: é a primeira que ainda não está firme.");
    expect(lerDiagnostico(ordem, [{ licaoId: "a", acertou: false, confianca: 3 }]).frase).toContain("você respondeu com certeza e a resposta era outra");
    expect(lerDiagnostico(ordem, [{ licaoId: "a", acertou: true, confianca: 2 }, { licaoId: "b", acertou: true, confianca: 3 }])).toMatchObject({ comecarEm: "c" });
    expect(lerDiagnostico(ordem, ordem.map((l) => ({ licaoId: l.id, acertou: true, confianca: 3 as const }))).comecarEm).toBeNull();
    expect(lerDiagnostico(ordem, []).comecarEm).toBe("a");
  });
  it("a nota sai dos números da pessoa; sem resposta não há nota", () => {
    expect(notaDaLicao({ vistos: 4, total: 4, seg: 300, perguntas: [{ pergunta: "a", erros: 0 }, { pergunta: "b", erros: 0 }] }, 5)).toEqual({ acerto: 100, ritmo: 100, ate: 100, nota: 100, leitura: "A lição cumpriu o papel." });
    expect(notaDaLicao({ vistos: 4, total: 4, seg: 300, perguntas: [{ pergunta: "a", erros: 2 }, { pergunta: "b", erros: -1 }, { pergunta: "c", erros: 0 }] }, 5)).toMatchObject({ acerto: 33, leitura: "A maioria das perguntas pediu mais de uma tentativa: a explicação não chegou." });
    expect(notaDaLicao({ vistos: 4, total: 4, seg: 1500, perguntas: [{ pergunta: "a", erros: 0 }] }, 5)).toMatchObject({ ritmo: 20, nota: 88 });
    expect(notaDaLicao({ vistos: 2, total: 4, seg: 0, perguntas: [{ pergunta: "a" }] }, 5)).toMatchObject({ acerto: null, nota: null, ate: 50 });
  });
  it("o estudo em Markdown traz fases, lições, texto e a resposta marcada", () => {
    const md = estudoEmMarkdown(ESTUDO_EXEMPLO.titulo, arvore, arquivosDa);
    expect(md.startsWith(`# ${ESTUDO_EXEMPLO.titulo}\n`)).toBe(true);
    expect(md).toContain(`## 1. ${arvore[0].titulo}`);
    expect(md).toContain("- [x] ");
    const comTexto = todas.find((l) => passosDaLicao(arquivosDa(l.id)).some((p) => p.tipo === "texto"));
    expect(comTexto && md.includes(comTexto.titulo)).toBe(true);
  });
});
