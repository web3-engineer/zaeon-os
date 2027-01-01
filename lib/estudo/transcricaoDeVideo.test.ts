import { describe, expect, it } from "vitest";
import { buscar, emVolta, idDoYoutube, lerTranscricao, linkNoTempo, notasEmMarkdown, perguntaNoTempo, relogio, trechos } from "./transcricaoDeVideo";

const SRT = "1\n00:00:01,000 --> 00:00:04,000\nHoje vamos falar de <i>fotossíntese</i>.\n\n2\n00:00:04,000 --> 00:00:09,500\nA planta usa luz,\nágua e gás carbônico.\n\n3\n00:01:10,000 --> 00:01:15,000\nO cloroplasto é onde tudo acontece.\n";
const YT = "0:00\nOlá, pessoal\n0:07\nvamos medir a tensão\n1:02:03\nfim da aula";
describe("estudar um vídeo pela transcrição", () => {
  it("lê SRT (várias linhas, marcação tirada), VTT e o formato de copiar do YouTube", () => {
    expect(lerTranscricao(SRT)).toEqual([{ t: 1, texto: "Hoje vamos falar de fotossíntese." }, { t: 4, texto: "A planta usa luz, água e gás carbônico." }, { t: 70, texto: "O cloroplasto é onde tudo acontece." }]);
    expect(lerTranscricao("WEBVTT\nKind: captions\n\n00:02.500 --> 00:05.000\nprimeira\n\n00:05.000 --> 00:08.000\nprimeira\n\n00:08.000 --> 00:09.000\nsegunda")).toEqual([{ t: 2, texto: "primeira" }, { t: 8, texto: "segunda" }]);   // repetição seguida some
    expect(lerTranscricao(YT)).toEqual([{ t: 0, texto: "Olá, pessoal" }, { t: 7, texto: "vamos medir a tensão" }, { t: 3723, texto: "fim da aula" }]);
    expect(lerTranscricao("[00:12] começa aqui\n(1:30) - depois isso\ntexto solto sem tempo antes? não, continua")).toEqual([{ t: 12, texto: "começa aqui" }, { t: 90, texto: "depois isso texto solto sem tempo antes? não, continua" }]);
    expect(lerTranscricao("só prosa, sem tempo nenhum")).toEqual([]);
  });
  it("junta em trechos de um minuto, mostra o relógio e busca sem acento", () => {
    const f = lerTranscricao(SRT), t = trechos(f);
    expect(t).toEqual([{ de: 1, ate: 4, texto: "Hoje vamos falar de fotossíntese. A planta usa luz, água e gás carbônico." }, { de: 70, ate: 70, texto: "O cloroplasto é onde tudo acontece." }]);
    expect([relogio(0), relogio(70), relogio(3723)]).toEqual(["0:00", "1:10", "1:02:03"]);
    expect(buscar(t, "FOTOSSINTESE").map((x) => x.de)).toEqual([1]); expect(buscar(t, "a")).toHaveLength(2); expect(buscar(t, "mitose")).toEqual([]);
  });
  it("acha o id do YouTube nos formatos comuns e monta o link no tempo", () => {
    expect(["https://www.youtube.com/watch?v=dQw4w9WgXcQ&t=3s", "https://youtu.be/dQw4w9WgXcQ?si=x", "https://www.youtube.com/shorts/dQw4w9WgXcQ", "https://exemplo.com/watch?v=dQw4w9WgXcQ", "dQw4w9WgXcQ"].map(idDoYoutube)).toEqual(["dQw4w9WgXcQ", "dQw4w9WgXcQ", "dQw4w9WgXcQ", null, null]);
    expect(linkNoTempo("dQw4w9WgXcQ", 70.9)).toBe("https://www.youtube.com/watch?v=dQw4w9WgXcQ&t=70s");
  });
  it("monta a pergunta com o que é dito em volta do minuto e as notas em Markdown, em ordem de tempo", () => {
    const f = lerTranscricao(SRT);
    expect(emVolta(f, 4)).toBe("Hoje vamos falar de fotossíntese. A planta usa luz, água e gás carbônico.");
    expect(perguntaNoTempo(f, 70, "  o que é   cloroplasto? ", "Aula 3")).toBe("No vídeo “Aula 3”, por volta de 1:10, é dito:\n“O cloroplasto é onde tudo acontece.”\n\nMinha dúvida: o que é cloroplasto?\nResponda com base nesse trecho; se ele não bastar, diga o que falta.");
    expect(perguntaNoTempo(f, 600, "")).toContain("(sem fala registrada nesse ponto)");
    expect(notasEmMarkdown("Aula 3", [{ t: 70, texto: "rever isso" }, { t: 1, texto: "tema" }], f, "dQw4w9WgXcQ")).toBe("# Notas do vídeo: Aula 3\n\n## [0:01](https://www.youtube.com/watch?v=dQw4w9WgXcQ&t=1s)\n\ntema\n\n> Hoje vamos falar de fotossíntese. A planta usa luz, água e gás carbônico.\n\n## [1:10](https://www.youtube.com/watch?v=dQw4w9WgXcQ&t=70s)\n\nrever isso\n\n> O cloroplasto é onde tudo acontece.\n");
    expect(notasEmMarkdown("", [], f)).toBe("# Notas do vídeo\n\n(nenhuma nota)\n");
  });
});
