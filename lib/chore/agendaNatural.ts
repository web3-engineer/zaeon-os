/** AGENDA EM PALAVRAS: "toda segunda às 8h", "todo dia 7h30", "a cada 2 horas", "dia 5 de cada mês às 9h", "seg a sex 18h".
 *  Puro e sem modelo: lê a frase, devolve a regra, a expressão cron, a próxima vez e a frase de volta para a pessoa conferir.
 *  Horas no relógio local de quem chama (o Date passado). Frase que não dá para ler devolve null, nunca um palpite. */
export type Agenda =
  | { tipo: "semanal"; minutos: number; /** 0 = domingo; vazio = todo dia */ dias: number[] }
  | { tipo: "mensal"; minutos: number; diaDoMes: number }
  | { tipo: "intervalo"; /** de quantos em quantos minutos */ cada: number };

const sem = (t: string) => t.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase().replace(/\s+/g, " ").trim();
const DIA: [RegExp, number][] = [[/\bdom(ingo)?s?\b/, 0], [/\bseg(unda)?s?\b/, 1], [/\bter(ca)?s?\b/, 2], [/\bqua(rta)?s?\b/, 3], [/\bqui(nta)?s?\b/, 4], [/\bsex(ta)?s?\b/, 5], [/\bsab(ado)?s?\b/, 6]];
const NOME = ["domingo", "segunda", "terça", "quarta", "quinta", "sexta", "sábado"];
const PERIODO: [RegExp, number][] = [[/\bde manha\b|\bpela manha\b|\bcedo\b/, 8 * 60], [/\bmeio[- ]dia\b/, 12 * 60], [/\ba tarde\b|\bde tarde\b/, 15 * 60], [/\ba noite\b|\bde noite\b/, 20 * 60], [/\bmeia[- ]noite\b/, 0]];

/** a hora da frase em minutos do dia, ou null */
export function horaDe(frase: string): number | null {
  const t = sem(frase);
  const m = /\b(\d{1,2})\s?(?::|h)\s?(\d{2})\b/.exec(t) ?? /\b(\d{1,2})\s?(?:h|hs|horas?)\b(?!\s*em\b)/.exec(t)
    ?? /\b(\d{1,2})(?= (?:da|de|a) (?:manha|tarde|noite)\b)/.exec(t);
  if (m) {
    let h = Number(m[1]); const min = Number(m[2] ?? 0);
    if (h < 12 && /\b(da|a|de) (tarde|noite)\b/.test(t)) h += 12;
    return h <= 23 && min <= 59 ? h * 60 + min : null;
  }
  for (const [re, v] of PERIODO) if (re.test(t)) return v;
  return null;
}

export function lerAgenda(frase: string): Agenda | null {
  const t = sem(frase);
  const cada = /\ba cada (\d{1,3})?\s?(min(uto)?s?|h(ora)?s?)\b/.exec(t) ?? /\bde (\d{1,3}) em \1 (min(uto)?s?|h(ora)?s?)\b/.exec(t);
  if (cada) { const n = Number(cada[1] ?? 1) * (cada[2].startsWith("h") ? 60 : 1); return n >= 5 && n <= 24 * 60 ? { tipo: "intervalo", cada: n } : null; }
  if (/\bde hora em hora\b|\btoda hora\b/.test(t)) return { tipo: "intervalo", cada: 60 };
  const minutos = horaDe(t);
  const mes = /\b(?:todo )?dia (\d{1,2})\b(?: de (?:cada|todo) mes)?/.exec(t);
  if (mes && /\bmes\b|\bmensal/.test(t)) { const d = Number(mes[1]); return d >= 1 && d <= 31 && minutos !== null ? { tipo: "mensal", minutos, diaDoMes: d } : null; }
  if (minutos === null) return null;
  const faixa = /\b(dom|seg|ter|qua|qui|sex|sab)\w*(?:-feira)? (?:a|ate) (dom|seg|ter|qua|qui|sex|sab)/.exec(t);
  let dias: number[] = [];
  if (faixa) { const ix = (s: string) => ["dom", "seg", "ter", "qua", "qui", "sex", "sab"].indexOf(s); for (let d = ix(faixa[1]); ; d = (d + 1) % 7) { dias.push(d); if (d === ix(faixa[2])) break; } }
  else if (/\bdias? uteis\b|\bdurante a semana\b/.test(t)) dias = [1, 2, 3, 4, 5];
  else if (/\bfi(m|ns) de semana\b/.test(t)) dias = [0, 6];
  else dias = DIA.filter(([re]) => re.test(t)).map(([, d]) => d);
  const todoDia = /\btodo dia\b|\btodos os dias\b|\bdiariamente\b|\btoda (manha|tarde|noite)\b/.test(t);
  if (!dias.length && !todoDia) return null;
  return { tipo: "semanal", minutos, dias: todoDia && !dias.length ? [] : [...new Set(dias)].sort((a, b) => a - b) };
}

/** expressão cron de cinco campos (minuto hora dia mês dia-da-semana) */
export function cronDe(a: Agenda): string {
  if (a.tipo === "intervalo") return a.cada % 60 === 0 ? `0 */${a.cada / 60} * * *`.replace("*/1 ", "* ").replace("*/24 ", "0 ") : `*/${a.cada} * * * *`;
  const h = Math.floor(a.minutos / 60), m = a.minutos % 60;
  return a.tipo === "mensal" ? `${m} ${h} ${a.diaDoMes} * *` : `${m} ${h} * * ${a.dias.length && a.dias.length < 7 ? a.dias.join(",") : "*"}`;
}

/** a próxima vez depois de `agora` (nunca o próprio instante) */
export function proximaVez(a: Agenda, agora: Date): Date {
  if (a.tipo === "intervalo") { const ms = a.cada * 60_000; const ini = new Date(agora); ini.setHours(0, 0, 0, 0); return new Date(ini.getTime() + (Math.floor((agora.getTime() - ini.getTime()) / ms) + 1) * ms); }
  const d = new Date(agora); d.setSeconds(0, 0); d.setHours(Math.floor(a.minutos / 60), a.minutos % 60);
  for (let i = 0; i < 400; i++, d.setDate(d.getDate() + 1)) {
    if (d.getTime() <= agora.getTime()) continue;
    if (a.tipo === "mensal" ? d.getDate() === a.diaDoMes : !a.dias.length || a.dias.includes(d.getDay())) return d;
  }
  return d;
}

const hhmm = (m: number) => `${Math.floor(m / 60)}h${m % 60 ? String(m % 60).padStart(2, "0") : ""}`;
export function descreverAgenda(a: Agenda): string {
  if (a.tipo === "intervalo") return a.cada % 60 === 0 ? (a.cada === 60 ? "de hora em hora" : `a cada ${a.cada / 60} horas`) : `a cada ${a.cada} minutos`;
  if (a.tipo === "mensal") return `todo dia ${a.diaDoMes}, às ${hhmm(a.minutos)}`;
  const d = a.dias;
  const quando = !d.length || d.length === 7 ? "todo dia" : d.join() === "1,2,3,4,5" ? "de segunda a sexta" : d.join() === "0,6" ? "aos fins de semana" : d.map((x) => NOME[x]).join(", ").replace(/, ([^,]+)$/, " e $1");
  return `${quando}, às ${hhmm(a.minutos)}`;
}
