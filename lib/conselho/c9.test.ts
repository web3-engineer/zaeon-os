import { describe, it, expect } from "vitest";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { achadosDePII, semPII, palavrasDeNome } from "./pii";
import { filtrarPadroes, ensinarPlataforma, materialDoEstudo, REGRAS_DO_PADRAO, type DepsPadroes } from "./padroes";
import { gatilhosAutomaticos, heranca, livroDoCiclo, avancarPeloDono } from "./ciclo";
import { avancarArvore, montar, COMPORTAMENTO_MAX } from "./orquestrador";
import { reavaliarGatilhos } from "./gatilhos";
import { memoriaDoConselho } from "./memoria";
import { mundo, memoriaFake, E1, DONO, EDITOR, ENV_ON } from "./fakes";

const DIA = 24 * 3600_000;
const SISTEMA = "f".repeat(24);
const CX = { nomes: ["Ana Souza", "Bia Lima", "Caio"], titulo: "App de caronas" };

/** leva o estudo do ciclo 1 inteiro (1..7), um dia por nível para não bater no teto do dia */
async function ateOSete(w: ReturnType<typeof mundo>) {
  await montar(w.deps, E1); await w.rodarFila();
  for (const g of ["fase2", "produto_provada", "quase_final", "concluido"] as const) {
    w.avancar(DIA); await avancarArvore(w.deps, E1, g); await w.rodarFila();
  }
}
const niveis = (w: ReturnType<typeof mundo>) => w.db._t.nos.map((n: any) => `${n.ciclo}.${n.nivel}:${n.estado}`);

describe("T-PII: o filtro de dados pessoais dos Padrões", () => {
  it("T-PII-1: e-mail, telefone, link e @perfil reprovam", () => {
    expect(achadosDePII("Escreva para ana@exemplo.com.br antes de lançar.")).toEqual(["email", "link"]);
    expect(achadosDePII("Ligar no (85) 99999-0000 resolveu.")).toEqual(["telefone"]);
    expect(achadosDePII("CPF 123.456.789-09 no cadastro")).toEqual(["telefone"]);
    expect(achadosDePII("Veja em https://caronas.app/teste")).toEqual(["link"]);
    expect(achadosDePII("o site caronas.com.br caiu")).toEqual(["link"]);
    expect(achadosDePII("Peça ajuda ao @caio.dev")).toContain("perfil");
  });
  it("T-PII-2: nome de quem participou reprova (com ou sem acento, em qualquer caixa); palavra parecida não", () => {
    expect(palavrasDeNome(["Ana Souza", "João da Silva", null])).toEqual(["ana", "souza", "joao", "silva"]);
    expect(achadosDePII("A ANA validou com 5 pessoas.", CX)).toEqual(["nome"]);
    expect(achadosDePII("Quem fechou foi o joão.", { nomes: ["João da Silva"] })).toEqual(["nome"]);
    expect(semPII("Uma semana de validação com 5 pessoas evita retrabalho.", CX)).toBe(true); // "semana" não é "Ana"
    expect(semPII("Validar da forma mais barata antes de construir.", { nomes: ["João da Silva"] })).toBe(true); // "da" é ligação
  });
  it("T-PII-3: o título literal do estudo reprova; sem título e sem nomes, frase geral passa", () => {
    expect(achadosDePII("No App  de Caronas o banco gratuito bastou.", CX)).toEqual(["titulo"]);
    expect(semPII("Em apps de mobilidade, o banco gratuito basta até 1.000 usuários.", CX)).toBe(true);
    expect(semPII("Testar com 5 pessoas antes de escrever código.")).toBe(true);
  });
});

describe("T-PAD2: os Padrões da referência", () => {
  const BOM1 = "Validar a ideia com 5 pessoas antes de escrever código evita refazer a primeira versão.";
  const BOM2 = "Em projetos de turma, dividir por entrega funciona melhor do que dividir por tecnologia.";
  it("filtrarPadroes: 1 a 3 frases, no tamanho, sem repetição e sem dado pessoal", () => {
    const r = filtrarPadroes({ padroes: [BOM1, "A Ana validou com 5 pessoas e isso salvou o App de caronas.", "curto", BOM1.toUpperCase(), 7, BOM2, `${BOM2} De novo.`, `${BOM1} Outra vez.`] }, CX);
    expect(r.aceitos).toEqual([BOM1, BOM2, `${BOM2} De novo.`]);
    expect(r.descartados.map((d) => d.motivo)).toEqual(["nome,titulo", "tamanho", "repetido", "sobrou"]);
    expect(filtrarPadroes(null, CX).aceitos).toEqual([]); expect(filtrarPadroes({ padroes: "x" }, CX).aceitos).toEqual([]);
    expect(REGRAS_DO_PADRAO).toContain("PROIBIDO: nome de pessoa, e-mail, telefone, link");
  });
  async function pronto(o: { padroes?: unknown; env?: Record<string, string | undefined>; concluir?: boolean } = {}) {
    const w = mundo({ env: { ...ENV_ON, CONSELHO_TENANT_SISTEMA: SISTEMA, ...o.env } });
    await ateOSete(w);
    if (o.concluir !== false) w.db._t.estudos[0].concluidoEm = new Date(w.agora());
    const mem = memoriaFake(); const pedidos: any[] = [];
    const d: DepsPadroes = {
      db: w.db, agora: w.agora, env: w.deps.env, memory: () => mem.api,
      modelo: { json: async (a) => { pedidos.push(a); return o.padroes ?? { padroes: [BOM1, "A Bia Lima resolveu tudo pelo bia@x.com", BOM2] }; } },
    };
    return { w, mem, d, pedidos };
  }
  it("só o dono, só concluído, só com o tenant do sistema; nada é gravado nas recusas", async () => {
    const { w, mem, d, pedidos } = await pronto({ concluir: false });
    expect(await ensinarPlataforma(d, E1, DONO)).toEqual({ ok: false, motivo: "nao_concluido" });
    w.db._t.estudos[0].concluidoEm = new Date();
    expect(await ensinarPlataforma(d, E1, EDITOR)).toEqual({ ok: false, motivo: "sem_permissao" });
    expect(await ensinarPlataforma(d, E1, "9".repeat(24))).toEqual({ ok: false, motivo: "nao_existe" });
    expect(await ensinarPlataforma({ ...d, env: ENV_ON }, E1, DONO)).toEqual({ ok: false, motivo: "desligado" });
    expect(await ensinarPlataforma({ ...d, env: { CONSELHO_TENANT_SISTEMA: SISTEMA } }, E1, DONO)).toEqual({ ok: false, motivo: "nao_existe" }); // flag desligada
    expect(mem.gavetas).toEqual([]); expect(pedidos).toEqual([]);
  });
  it("grava só as frases limpas no tenant do SISTEMA, na ala da referência, sem apontar para o estudo; uma vez só", async () => {
    const { w, mem, d, pedidos } = await pronto();
    expect(await ensinarPlataforma(d, E1, DONO)).toEqual({ ok: true, gravados: 2, descartados: 1 });
    expect(mem.gavetas.map((g) => g.text)).toEqual([BOM1, BOM2]);
    const ref = w.db._t.conselhos[0].refIds[0];
    for (const g of mem.gavetas) {
      expect(g).toMatchObject({ userId: SISTEMA, wing: { kind: "agente", label: `ref:${ref}` }, room: "padrao", kind: "nota" });
      expect(JSON.stringify(g)).not.toContain(E1); expect(JSON.stringify(g)).not.toContain(DONO);
      expect((g as any).sourceRef).toBeUndefined(); expect((g.meta as any)?.expiraEm).toBeUndefined(); // não expira
    }
    expect(pedidos[0]).toMatchObject({ tier: "barato", fase: "conselho-padrao", system: REGRAS_DO_PADRAO });
    expect(pedidos[0].user).toBe(materialDoEstudo(w.db._t.nos as never));
    expect(pedidos[0].user).not.toMatch(/Ana|Bia|Caio/); // o material não leva passo por pessoa
    expect(await ensinarPlataforma(d, E1, DONO)).toEqual({ ok: false, motivo: "ja" });
    expect(mem.gavetas).toHaveLength(2);
    // e o próximo conselho da MESMA referência lê os padrões como dado
    const memoria = memoriaDoConselho({ db: w.db as never, memory: () => mem.api, agora: w.agora, env: d.env });
    expect(await memoria.lerLivro({ estudoId: E1, donoId: DONO, refId: ref })).toContain(BOM1);
    expect(await memoriaDoConselho({ db: w.db as never, memory: () => mem.api, agora: w.agora, env: ENV_ON }).lerLivro({ estudoId: E1, donoId: DONO, refId: ref })).not.toContain(BOM1);
  });
  it("tudo reprovado ou modelo fora → nada gravado, nada marcado (dá para tentar de novo)", async () => {
    const { mem, d } = await pronto({ padroes: { padroes: ["A Ana Souza fez tudo sozinha no App de caronas, parabéns."] } });
    expect(await ensinarPlataforma(d, E1, DONO)).toEqual({ ok: true, gravados: 0, descartados: 1 });
    d.modelo = { json: async () => { throw new Error("fora"); } };
    expect(await ensinarPlataforma(d, E1, DONO)).toEqual({ ok: true, gravados: 0, descartados: 0 });
    expect(mem.gavetas).toEqual([]);
  });
  it("a rota: flag desligada 404, pede o aceite explícito, e as env novas estão no deploy e no compose", () => {
    const rota = readFileSync(join(process.cwd(), "app/api/estudo/[id]/conselho/ensinar/route.ts"), "utf8");
    expect(rota).toMatch(/if \(!conselhoOn\(\)\) return naoExiste\(\);/); expect(rota).toMatch(/body\?\.aceito !== true/); expect(rota).toMatch(/mesmaOrigem\(req\)/);
    const deploy = readFileSync(join(process.cwd(), ".github/workflows/deploy.yml"), "utf8"), compose = readFileSync(join(process.cwd(), "docker-compose.beta.yml"), "utf8");
    expect(deploy.split("CONSELHO_TENANT_SISTEMA").length - 1).toBe(4); // env (nome + vars.) + envs + laço
    expect(compose.split("CONSELHO_TENANT_SISTEMA: ").length - 1).toBe(2); // web e worker
  });
});

describe("T-CIC2: os ciclos 2+ (Temporadas)", () => {
  it("T-CIC2-1: o 7 decidido com o estudo concluído abre o ciclo 2 no nível 4, com o registro do 7 na pauta", async () => {
    const w = mundo(); await ateOSete(w);
    expect(niveis(w)).toEqual(["1.1:decidido", "1.2:decidido", "1.3:decidido", "1.4:decidido", "1.5:decidido", "1.6:decidido", "1.7:decidido"]);
    w.avancar(DIA);
    expect(await avancarArvore(w.deps, E1, "concluido")).toEqual({ ciclo: 2, niveis: [4] });
    await w.rodarFila();
    expect(niveis(w).slice(7)).toEqual(["2.4:decidido"]);
    expect(w.db._t.conselhos[0].ciclo).toBe(2);
    const no = w.db._t.nos[7], h = heranca(w.db._t.nos as never, 2)!;
    expect(h).toMatch(/^Temporada 2\. O ciclo anterior terminou no nível 7 \(/);
    expect(no.pauta.resumosAnteriores[0]).toBe(h);
    expect(h).toContain(w.db._t.nos[6].registro.motivo);
    // só o nível 4 abre com a herança; o 5 do ciclo 2 e qualquer nível do ciclo 1 não
    expect(livroDoCiclo(["a"], w.db._t.nos as never, 2, 5)).toEqual(["a"]); expect(livroDoCiclo(["a"], w.db._t.nos as never, 1, 4)).toEqual(["a"]);
    expect(heranca(w.db._t.nos.slice(0, 6) as never, 2)).toBeNull();
  });
  it("T-CIC2-2: o Livro cresce (append): as atas e os registros do ciclo 1 continuam inteiros; nada é sobrescrito", async () => {
    const mem = memoriaFake();
    const w0 = mundo();
    const w = mundo({ extras: { memoria: memoriaDoConselho({ db: w0.db as never, memory: () => mem.api }) } });
    (w.deps.memoria as any) = memoriaDoConselho({ db: w.db as never, memory: () => mem.api, agora: w.agora });
    await ateOSete(w);
    const livro1 = mem.gavetas.filter((g) => g.wing.label === `estudo:${E1}`).map((g) => g.text);
    const registros1 = JSON.stringify(w.db._t.nos.slice(0, 7).map((n: any) => n.registro)), atas1 = w.db._t.arquivos.length;
    expect(livro1.length).toBeGreaterThanOrEqual(7);
    w.avancar(DIA); await avancarArvore(w.deps, E1, "concluido"); await w.rodarFila();
    const livro2 = mem.gavetas.filter((g) => g.wing.label === `estudo:${E1}`).map((g) => g.text);
    expect(livro2.slice(0, livro1.length)).toEqual(livro1); expect(livro2.length).toBeGreaterThan(livro1.length);
    expect(JSON.stringify(w.db._t.nos.slice(0, 7).map((n: any) => n.registro))).toBe(registros1);
    expect(w.db._t.arquivos.length).toBe(atas1 + 1);
  });
  it("do ciclo 2 em diante os gatilhos da Sala não andam sozinhos; quem anda é o dono, um nível por vez", async () => {
    expect([gatilhosAutomaticos(1), gatilhosAutomaticos(2), gatilhosAutomaticos(3)]).toEqual([true, false, false]);
    const w = mundo(); await ateOSete(w);
    w.db._t.estudos[0].concluidoEm = new Date(w.agora());
    w.db._t.users[0].progressoEstudos = { [E1]: { feitas: ["l1", "l2", "l3", "l4"] } };
    w.avancar(DIA);
    expect(await reavaliarGatilhos(w.deps, E1)).toEqual([4]); // ciclo 1 fechado + concluído → abre a Temporada 2
    await w.rodarFila();
    for (let i = 0; i < 3; i++) { w.avancar(DIA); expect(await reavaliarGatilhos(w.deps, E1)).toEqual([]); await w.rodarFila(); }
    expect(niveis(w).slice(7)).toEqual(["2.4:decidido"]); // sem o guarda, abriria 2.5, 2.6, 2.7 e a Temporada 3 sozinho
    const avancar = (id: string, g: any) => avancarArvore(w.deps, id, g);
    for (const n of [5, 6, 7]) { w.avancar(DIA); expect(await avancarPeloDono(avancar, E1, { concluido: true })).toEqual({ ciclo: 2, niveis: [n] }); await w.rodarFila(); }
    w.avancar(DIA);
    expect(await avancarPeloDono(avancar, E1, { concluido: false })).toEqual({ ciclo: 2, niveis: [] }); // sem concluir, não há Temporada nova
    expect(await avancarPeloDono(avancar, E1, { concluido: true })).toEqual({ ciclo: 3, niveis: [4] });
    const rota = readFileSync(join(process.cwd(), "app/api/estudo/[id]/conselho/route.ts"), "utf8");
    expect(rota).toMatch(/if \(r\.papel !== "dono"\) return semPermissao\(\);\s*\n\s*const deps = await depsReais\(\);\s*\n\s*const aberto = await avancarPeloDono/);
  });
});

describe("o lugar do comportamento (C9)", () => {
  it("o texto configurado no agente entra no system DAQUELE membro, cortado no teto; sem configuração nada muda", async () => {
    const semNada = mundo(); await montar(semNada.deps, E1); await semNada.rodarFila();
    expect(semNada.chamadas.some((c) => c.system.includes("Como você se comporta:"))).toBe(false);
    const pedidos: string[][] = [];
    const w = mundo({ extras: { comportamentoDe: async (ks) => { pedidos.push(ks); return { [ks[0]]: `Seja direto. ${"x".repeat(2000)}` }; } } });
    await montar(w.deps, E1); await w.rodarFila();
    const alvo = pedidos[0][0];
    const dele = w.chamadas.filter((c) => c.fase === "conselho-fala" && c.agentKey === alvo), outros = w.chamadas.filter((c) => c.fase === "conselho-fala" && c.agentKey !== alvo);
    expect(dele.length).toBeGreaterThan(0);
    expect(dele.every((c) => c.system.includes("Como você se comporta:\nSeja direto."))).toBe(true);
    expect(outros.some((c) => c.system.includes("Como você se comporta:"))).toBe(false);
    expect(Math.max(...dele.map((c) => c.system.match(/x+/g)!.sort((a, b) => b.length - a.length)[0].length))).toBeLessThanOrEqual(COMPORTAMENTO_MAX);
    // a leitura falhou → o conselho segue com o padrão
    const q = mundo({ extras: { comportamentoDe: async () => { throw new Error("banco fora"); } } });
    await montar(q.deps, E1); expect(await q.rodarFila()).toEqual([]);
    expect(q.db._t.nos.map((n: any) => n.estado)).toEqual(["decidido", "decidido", "decidido"]);
  });
  it("o admin grava o campo (≤ 800, vazio = null) e a fiação real lê do AgentProfile", () => {
    const rota = readFileSync(join(process.cwd(), "app/api/admin/agents/[agentKey]/route.ts"), "utf8");
    expect(rota).toMatch(/data\.comportamento = typeof b\.comportamento === "string" \? b\.comportamento\.trim\(\)\.slice\(0, 800\) \|\| null : null;/);
    expect(readFileSync(join(process.cwd(), "prisma/schema.prisma"), "utf8")).toMatch(/model AgentProfile \{[^}]*comportamento String\?/);
    expect(readFileSync(join(process.cwd(), "lib/conselho/deps.server.ts"), "utf8")).toMatch(/select: \{ agentKey: true, comportamento: true \}/);
  });
});
