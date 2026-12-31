import { describe, expect, it } from "vitest";
import { agendaEmIcs, dobrar, regraDe, textoIcs } from "./agendaIcs";
import { lerAgenda } from "./agendaNatural";

const agora = new Date(2026, 11, 31, 10, 0, 0); // quinta-feira

describe("agenda em arquivo de calendário", () => {
  it("a frase vira a regra de repetição certa", () => {
    expect(regraDe(lerAgenda("seg a sex 18h")!)).toBe("FREQ=WEEKLY;BYDAY=MO,TU,WE,TH,FR");
    expect(regraDe(lerAgenda("todo dia 7h30")!)).toBe("FREQ=DAILY");
    expect(regraDe(lerAgenda("dia 5 de cada mês às 9h")!)).toBe("FREQ=MONTHLY;BYMONTHDAY=5");
    expect(regraDe(lerAgenda("a cada 2 horas")!)).toBeNull();
    expect(agendaEmIcs("x", lerAgenda("a cada 2 horas")!, agora)).toBeNull();
  });
  it("começa na próxima vez, dura o pedido, e o texto é escapado", () => {
    const s = agendaEmIcs("Física; forças, 1\nfim", lerAgenda("toda segunda às 8h")!, agora, { minutos: 45, nota: "Revisar a lição 2" })!;
    expect(s.startsWith("BEGIN:VCALENDAR\r\nVERSION:2.0\r\n")).toBe(true); expect(s.endsWith("END:VCALENDAR\r\n")).toBe(true);
    expect(s).toContain("DTSTART:20270104T080000\r\n"); expect(s).toContain("DTEND:20270104T084500\r\n");
    expect(s).toContain("RRULE:FREQ=WEEKLY;BYDAY=MO\r\n"); expect(s).toContain("SUMMARY:Física\\; forças\\, 1 fim\r\n");
    expect(s).toContain("DESCRIPTION:Revisar a lição 2\r\n"); expect(s).toContain("DTSTAMP:");
    expect(s.split("\r\n").every((l) => l.length <= 75)).toBe(true);
    expect(agendaEmIcs("x", lerAgenda("todo dia 7h30")!, agora)).toContain("DTSTART:20270101T073000");
    expect(agendaEmIcs("x", lerAgenda("todo dia 11h")!, agora)).toContain("DTSTART:20261231T110000");
  });
  it("texto longo é cortado e dobrado sem perder o formato", () => {
    expect(textoIcs("a\\b")).toBe("a\\\\b"); expect(textoIcs("x".repeat(500))).toHaveLength(200);
    const s = agendaEmIcs("t".repeat(190), lerAgenda("todo dia 7h")!, agora)!;
    expect(s).toContain("\r\n t"); expect(s.split("\r\n").every((l) => l.length <= 75)).toBe(true);
  });
  it("a dobra conta bytes: linha cheia de acento não passa de 75 octetos e não perde letra", () => {
    const l = "SUMMARY:" + "ção".repeat(60), d = dobrar(l), enc = new TextEncoder();
    expect(d.split("\r\n").every((x) => enc.encode(x).length <= 75)).toBe(true);
    expect(d.split("\r\n ").join("")).toBe(l); expect(dobrar("curta")).toBe("curta");
  });
});
