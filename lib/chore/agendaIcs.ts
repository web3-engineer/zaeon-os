/** AGENDA EM ARQUIVO DE CALENDÁRIO (PURO): a regra lida de uma frase (lib/chore/agendaNatural) vira um evento que se repete, em
 *  .ics, para a pessoa pôr no calendário dela (Google, Apple, Outlook). Hora "flutuante": vale no relógio de quem abrir. */
import { proximaVez, type Agenda } from "./agendaNatural";

const DIA = ["SU", "MO", "TU", "WE", "TH", "FR", "SA"];
const d2 = (n: number) => String(n).padStart(2, "0");
const local = (d: Date) => `${d.getFullYear()}${d2(d.getMonth() + 1)}${d2(d.getDate())}T${d2(d.getHours())}${d2(d.getMinutes())}00`;
/** texto de um campo: escapa o que o formato reserva e tira quebras */
export const textoIcs = (t: string) => t.replace(/[\r\n]+/g, " ").replace(/([\\;,])/g, "\\$1").trim().slice(0, 200);
/** linha de até 75 octetos, como a norma pede: conta em bytes (letra acentuada vale 2) e nunca parte uma letra ao meio */
const bytes = (c: string) => { const n = c.codePointAt(0)!; return n < 0x80 ? 1 : n < 0x800 ? 2 : n < 0x10000 ? 3 : 4; };
export function dobrar(l: string): string {
  const out: string[] = []; let atual = "", tam = 0;
  for (const c of l) { const b = bytes(c), teto = out.length ? 73 : 74; if (tam + b > teto) { out.push(atual); atual = ""; tam = 0; } atual += c; tam += b; }
  out.push(atual);
  return out.join("\r\n ");
}
export function regraDe(a: Agenda): string | null {
  if (a.tipo === "mensal") return `FREQ=MONTHLY;BYMONTHDAY=${a.diaDoMes}`;
  if (a.tipo === "semanal") return !a.dias.length || a.dias.length === 7 ? "FREQ=DAILY" : `FREQ=WEEKLY;BYDAY=${a.dias.map((d) => DIA[d]).join(",")}`;
  return null;
}
/** null para "a cada N minutos/horas": isso não é horário de estudo para pôr no calendário */
export function agendaEmIcs(titulo: string, a: Agenda, agora: Date, o: { minutos?: number; nota?: string; id?: string } = {}): string | null {
  const regra = regraDe(a); if (!regra) return null;
  const ini = proximaVez(a, agora), fim = new Date(ini.getTime() + Math.min(480, Math.max(5, o.minutos ?? 30)) * 60_000);
  const carimbo = `${agora.getUTCFullYear()}${d2(agora.getUTCMonth() + 1)}${d2(agora.getUTCDate())}T${d2(agora.getUTCHours())}${d2(agora.getUTCMinutes())}${d2(agora.getUTCSeconds())}Z`;
  const linhas = ["BEGIN:VCALENDAR", "VERSION:2.0", "PRODID:-//Zaeon//Estudo//PT", "CALSCALE:GREGORIAN", "BEGIN:VEVENT", `UID:${o.id ?? `${local(ini)}-${Math.abs(hash(titulo))}`}@zaeon`, `DTSTAMP:${carimbo}`,
    `DTSTART:${local(ini)}`, `DTEND:${local(fim)}`, `RRULE:${regra}`, `SUMMARY:${textoIcs(titulo)}`, ...(o.nota ? [`DESCRIPTION:${textoIcs(o.nota)}`] : []),
    "BEGIN:VALARM", "ACTION:DISPLAY", "DESCRIPTION:Hora de estudar", "TRIGGER:-PT5M", "END:VALARM", "END:VEVENT", "END:VCALENDAR"];
  return linhas.map(dobrar).join("\r\n") + "\r\n";
}
function hash(t: string): number { let h = 0; for (const c of t) h = (Math.imul(h, 31) + c.charCodeAt(0)) | 0; return h; }
