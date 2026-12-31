/**
 * lib/montagem/validar — confere a montagem que a IA propôs antes de ela virar arquivo da lição: só peça do catálogo, só
 * pino que a peça tem, nada solto. O que não passa volta com o MOTIVO (o gerador pede de novo com ele). PURO.
 * Não é um simulador: não diz se o circuito funciona; garante que o que aparece na bancada existe e está ligado.
 */
import { CORES_DE_LED, FIOS, NOMES, PLACAS, acharPino, ehTipo, pinosDe } from "./catalogo";
import type { DadosDaMontagem, Ligacao, PecaDaMontagem } from "./tipos";

const MAX_PECAS = 10, MAX_FIOS = 32;
const txt = (v: unknown, max: number): string => (typeof v === "string" ? v.replace(/\s+/g, " ").trim().slice(0, max) : "");
const semAcento = (s: string): string => s.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase();
const ALIMENTA = /^(5V|3\.3V|3V3|VCC|VIN|VDD|V\+)/i, TERRA = /^(GND|VSS)/i;
const RODIZIO = ["amarelo", "verde", "azul", "laranja", "roxo", "branco"];

export type Validada = { ok: true; dados: DadosDaMontagem; /** em palavras, para a revisão e para não entregar resposta */ escrito: string } | { ok: false; motivo: string };

export function validarMontagem(v: unknown): Validada {
  const nao = (motivo: string) => ({ ok: false as const, motivo });
  const m = v as { pecas?: unknown; ligacoes?: unknown; explica?: unknown } | null;
  if (!m || !Array.isArray(m.pecas) || !Array.isArray(m.ligacoes)) return nao("a montagem precisa de \"pecas\" e \"ligacoes\"");
  if (m.pecas.length < 2 || m.pecas.length > MAX_PECAS) return nao(`a montagem tem de 2 a ${MAX_PECAS} peças`);
  if (!m.ligacoes.length || m.ligacoes.length > MAX_FIOS) return nao(`a montagem tem de 1 a ${MAX_FIOS} ligações`);

  const pecas: PecaDaMontagem[] = [], porId = new Map<string, PecaDaMontagem>();
  for (const p of m.pecas as { id?: unknown; tipo?: unknown; nome?: unknown; cor?: unknown; valor?: unknown }[]) {
    const id = semAcento(txt(p?.id, 16)).replace(/[^a-z0-9]/g, "");
    if (!id) return nao("toda peça precisa de um \"id\" curto (letras e números)");
    if (porId.has(id)) return nao(`duas peças com o id "${id}"`);
    if (!ehTipo(p?.tipo)) return nao(`a peça "${txt(p?.tipo, 30)}" não está no catálogo; use só os tipos listados`);
    const peca: PecaDaMontagem = { id, tipo: p.tipo, nome: txt(p?.nome, 40) || NOMES[p.tipo] };
    if (p.tipo === "led") { const cor = CORES_DE_LED[semAcento(txt(p?.cor, 12))]; if (cor) peca.cor = cor; }
    if (p.tipo === "resistor") { const ohms = Number(p?.valor); if (Number.isFinite(ohms) && ohms >= 1 && ohms <= 10_000_000) peca.valor = Math.round(ohms); }
    pecas.push(peca); porId.set(id, peca);
  }
  if (!pecas.some((p) => PLACAS.has(p.tipo))) return nao("a montagem precisa de uma placa (arduino-uno, arduino-nano, arduino-mega ou esp32)");

  const ponta = (s: unknown): { ok: true; id: string; pino: string } | { ok: false; motivo: string } => {
    const [bruto = "", ...resto] = txt(s, 40).split(":"), id = semAcento(bruto).replace(/[^a-z0-9]/g, ""), peca = porId.get(id);
    if (!peca) return { ok: false, motivo: `a ligação fala de "${bruto}", que não é o id de nenhuma peça` };
    const pino = acharPino(peca.tipo, resto.join(":"));
    return pino ? { ok: true, id, pino } : { ok: false, motivo: `${peca.tipo} não tem o pino "${resto.join(":")}"; os pinos dele: ${pinosDe(peca.tipo).slice(0, 40).join(" ")}` };
  };
  const ligacoes: Ligacao[] = [], vistas = new Set<string>(), ligadas = new Set<string>();
  let vez = 0;
  for (const l of m.ligacoes as { de?: unknown; para?: unknown; cor?: unknown }[]) {
    const a = ponta(l?.de), b = ponta(l?.para);
    if (!a.ok) return nao(a.motivo);
    if (!b.ok) return nao(b.motivo);
    const de = `${a.id}:${a.pino}`, para = `${b.id}:${b.pino}`;
    if (de === para) return nao(`a ligação liga ${de} nele mesmo`);
    const chave = [de, para].sort().join(" ");
    if (vistas.has(chave)) continue;
    vistas.add(chave); ligadas.add(a.id); ligadas.add(b.id);
    // a cor pedida vale; sem ela, vermelho na alimentação, preto no terra e as outras em rodízio
    const pedida = FIOS[semAcento(txt(l?.cor, 12))];
    const cor = pedida ?? ([a.pino, b.pino].some((p) => TERRA.test(p)) ? FIOS.preto! : [a.pino, b.pino].some((p) => ALIMENTA.test(p)) ? FIOS.vermelho! : FIOS[RODIZIO[vez++ % RODIZIO.length]!]!);
    ligacoes.push({ de, para, cor });
  }
  const solta = pecas.find((p) => !ligadas.has(p.id));
  if (solta) return nao(`a peça "${solta.id}" (${solta.tipo}) não está ligada a nada`);

  const explica = txt(m.explica, 240);
  const dizer = (s: string) => { const [id, pino] = s.split(":"); return `${porId.get(id!)!.nome} (${pino})`; };
  return { ok: true, dados: { pecas, ligacoes, ...(explica ? { explica } : {}) },
    escrito: `${pecas.map((p) => p.nome).join(", ")}. ${ligacoes.map((l) => `${dizer(l.de)} ligado a ${dizer(l.para)}`).join("; ")}. ${explica}` };
}

/** a lição monta um circuito com placa? (só então a montagem é oferecida ao gerador) */
export function falaDeMontagem(texto: string, titulo: string): boolean {
  const t = semAcento(`${titulo} ${texto}`);
  const placa = /\b(arduino|esp32|esp8266|microcontrolador\w*)\b/.test(t);
  const bancada = (t.match(/\b(protoboard|jumpers?|resistor\w*|leds?|sensor\w*|buzzer|servo|potenciometro|pino\w*|gnd|circuito\w*|ligue|conecte|fios?)\b/g) ?? []).length;
  return placa && bancada >= 3;
}

export const montagemLigada = (env: Record<string, string | undefined> = process.env): boolean => env.ESTUDO_MONTAGEM === "1";
