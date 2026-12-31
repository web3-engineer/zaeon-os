/**
 * LER A TRILHA DE UMA TAREFA (PURO): recebe a trilha exportada do console da orquestra (os eventos com o tempo
 * relativo em milissegundos, a fase, o rótulo e o agente) e diz para onde foi o tempo (por passo, por fase e por
 * agente), quais foram os passos mais lentos, onde parou quando falhou e, com duas trilhas, o que mudou de uma para a
 * outra. Só lê o texto colado: não roda a tarefa de novo nem consulta o banco. A duração de um passo é o intervalo
 * até o evento seguinte; o último evento não tem duração, a não ser que o total venha junto.
 */
export type Evento = { t: number; fase: string; rotulo: string; agente?: string };
export type Passo = Evento & { n: number; ms: number | null };
export type Trilha = { status: string; erro: string; totalMs: number; passos: Passo[]; motor: string };
export type Leitura = { trilha: Trilha; fases: { fase: string; ms: number; passos: number; parte: number }[]; agentes: { agente: string; ms: number; passos: number }[]; lentos: Passo[]; parou: Passo | null; avisos: string[] };

const txt = (v: unknown, max = 300) => (typeof v === "string" ? v.replace(/\s+/g, " ").trim().slice(0, max) : "");
/** aceita a lista de eventos ou o objeto da tarefa (com `eventos`, `status`, `erro`, `relatorio.ms`) */
export function lerTrilha(texto: string): Trilha | { erro: string } {
  let v: unknown; try { v = JSON.parse(String(texto ?? "").slice(0, 3_000_000)); } catch { return { erro: "Isto não é JSON. Cole a trilha exportada do console (a lista de eventos ou a tarefa inteira)." }; }
  const o = (v && typeof v === "object" && !Array.isArray(v) ? v : {}) as Record<string, unknown>, lista = Array.isArray(v) ? v : Array.isArray(o.eventos) ? o.eventos : null;
  if (!lista) return { erro: "Não achei a lista de eventos (um campo eventos, ou a lista direto)." };
  const ev: Evento[] = [];
  for (const x of lista.slice(0, 2000)) {
    if (!x || typeof x !== "object") continue; const e = x as Record<string, unknown>, t = Number(e.t);
    if (!Number.isFinite(t) || t < 0) continue;
    ev.push({ t, fase: txt(e.fase, 60) || "sem fase", rotulo: txt(e.rotulo) || "(sem rótulo)", ...(txt(e.agente, 60) ? { agente: txt(e.agente, 60) } : {}) });
  }
  if (!ev.length) return { erro: "A lista não tem nenhum evento com tempo (campo t, em milissegundos)." };
  ev.sort((a, b) => a.t - b.t);
  const rel = o.relatorio && typeof o.relatorio === "object" ? Number((o.relatorio as Record<string, unknown>).ms) : NaN, ultimo = ev[ev.length - 1].t;
  const totalMs = Number.isFinite(rel) && rel >= ultimo ? rel : ultimo;
  const passos = ev.map((e, i): Passo => ({ ...e, n: i + 1, ms: i < ev.length - 1 ? ev[i + 1].t - e.t : totalMs > ultimo ? totalMs - ultimo : null }));
  return { status: txt(o.status, 30) || "sem status", erro: txt(o.erro, 500), totalMs, passos, motor: txt(o.nomeMotor, 80) || txt(o.motor, 80) };
}
const FALHA = /\b(erro|error|falh\w*|fail\w*|timeout|tempo esgotado|recus\w*|exce[çc][ãa]o|exception|abort\w*)\b/i;
export function analisarTrilha(t: Trilha): Leitura {
  const soma = <K extends string>(chave: (p: Passo) => K | undefined) => { const m = new Map<K, { ms: number; passos: number }>(); for (const p of t.passos) { const k = chave(p); if (!k) continue; const a = m.get(k) ?? { ms: 0, passos: 0 }; a.ms += p.ms ?? 0; a.passos++; m.set(k, a); } return [...m.entries()].sort((a, b) => b[1].ms - a[1].ms); };
  const fases = soma((p) => p.fase).map(([fase, v]) => ({ fase, ...v, parte: t.totalMs > 0 ? v.ms / t.totalMs : 0 }));
  const agentes = soma((p) => p.agente).map(([agente, v]) => ({ agente, ...v }));
  const lentos = t.passos.filter((p) => (p.ms ?? 0) > 0).sort((a, b) => (b.ms ?? 0) - (a.ms ?? 0)).slice(0, 5);
  const falhou = t.status === "falhou" || Boolean(t.erro);
  const parou = falhou ? [...t.passos].reverse().find((p) => FALHA.test(p.rotulo)) ?? t.passos[t.passos.length - 1] : null;
  const avisos: string[] = [];
  if (lentos[0] && t.totalMs > 0 && (lentos[0].ms ?? 0) / t.totalMs >= 0.5) avisos.push(`Um passo só (o ${lentos[0].n}) levou ${Math.round(((lentos[0].ms ?? 0) / t.totalMs) * 100)}% do tempo.`);
  const repetidos = new Map<string, number>(); for (const p of t.passos) repetidos.set(`${p.fase}|${p.rotulo}`, (repetidos.get(`${p.fase}|${p.rotulo}`) ?? 0) + 1);
  const mais = [...repetidos.entries()].filter(([, n]) => n >= 3).sort((a, b) => b[1] - a[1])[0];
  if (mais) avisos.push(`O passo “${mais[0].split("|")[1]}” aparece ${mais[1]} vezes: pode ser nova tentativa ou laço.`);
  if (t.status === "fallback") avisos.push("A tarefa terminou pelo caminho reserva: o motor escolhido não entregou.");
  if (t.status === "rodando") avisos.push("A trilha é de uma tarefa que ainda estava rodando: o total é parcial.");
  if (t.passos.length >= 400) avisos.push("A trilha bateu no teto de 400 eventos: o fim pode ter ficado de fora.");
  return { trilha: t, fases, agentes, lentos, parou, avisos };
}
export function tempo(ms: number | null): string {
  if (ms === null) return "sem medida"; if (ms < 1000) return `${Math.round(ms)} ms`;
  const s = ms / 1000; if (s < 60) return `${s.toFixed(1).replace(".", ",")} s`; const m = Math.floor(s / 60); return `${m} min ${Math.round(s - m * 60)} s`;
}
const NOME_STATUS: Record<string, string> = { concluida: "concluída", fallback: "concluída pelo caminho reserva", falhou: "falhou", rodando: "ainda rodando" };
export function resumoDaTrilha(l: Leitura): string {
  const t = l.trilha; return `${t.passos.length} ${t.passos.length === 1 ? "passo" : "passos"} em ${tempo(t.totalMs)}, ${NOME_STATUS[t.status] ?? t.status}${l.fases[0] && t.totalMs > 0 ? `; a fase “${l.fases[0].fase}” ficou com ${Math.round(l.fases[0].parte * 100)}% do tempo` : ""}.`;
}
export type Comparacao = { totalA: number; totalB: number; diferenca: number; fases: { fase: string; a: number; b: number; diferenca: number }[]; passosA: number; passosB: number; frase: string };
/** B contra A: positivo = B mais lenta */
export function compararTrilhas(a: Leitura, b: Leitura): Comparacao {
  const nomes = [...new Set([...a.fases, ...b.fases].map((f) => f.fase))], de = (l: Leitura, f: string) => l.fases.find((x) => x.fase === f)?.ms ?? 0;
  const fases = nomes.map((fase) => ({ fase, a: de(a, fase), b: de(b, fase), diferenca: de(b, fase) - de(a, fase) })).sort((x, y) => Math.abs(y.diferenca) - Math.abs(x.diferenca));
  const totalA = a.trilha.totalMs, totalB = b.trilha.totalMs, d = totalB - totalA, pct = totalA > 0 ? Math.round((Math.abs(d) / totalA) * 100) : 0;
  const maior = fases[0] && fases[0].diferenca !== 0 ? `; a maior diferença está na fase “${fases[0].fase}” (${fases[0].diferenca > 0 ? "+" : "−"}${tempo(Math.abs(fases[0].diferenca))})` : "";
  return { totalA, totalB, diferenca: d, fases, passosA: a.trilha.passos.length, passosB: b.trilha.passos.length, frase: d === 0 ? `As duas levaram o mesmo tempo (${tempo(totalA)})${maior}.` : `A segunda foi ${tempo(Math.abs(d))} mais ${d > 0 ? "lenta" : "rápida"} (${pct}%)${maior}.` };
}
