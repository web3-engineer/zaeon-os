/**
 * #988 — as funções puras das Mensagens: só emoji, blocos, prévia de link (e a proteção do servidor), a conexão única do
 * Pusher, a ordem dos agentes, a prévia sem Markdown e a varredura dos seletores inválidos (a causa do selo do dia).
 */
import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";
import { readdirSync, readFileSync, statSync } from "node:fs";
import { join } from "node:path";
import { emojisSoltos, MAX_EMOJIS_GRANDES } from "./soEmoji";
import { cantosDaBolha, continuaBloco, PAUSA_NOVO_BLOCO_MS, posicaoNoBloco } from "./sequencia";
import { lerPrevia, linkDaMensagem } from "./previaLink";
import { previaDoLink, imagemDoLink } from "./previaLink.server";
import { semMarkdown, textoDaPrevia } from "./emojisAgentes";
import { separarFixadas, type ItemLista } from "./lista";

const pusher = vi.hoisted(() => ({ subscribe: vi.fn(), unsubscribe: vi.fn(), disconnect: vi.fn(), bind: vi.fn(), unbind: vi.fn(), conn: [] as [string, (s: { current: string }) => void][] , criados: 0 }));
vi.mock("pusher-js", () => ({
  default: class {
    connection = { bind: (e: string, f: (s: { current: string }) => void) => pusher.conn.push([e, f]), unbind: vi.fn() };
    constructor() { pusher.criados++; }
    subscribe(c: string) { pusher.subscribe(c); return { bind: pusher.bind, unbind: pusher.unbind }; }
    unsubscribe(c: string) { pusher.unsubscribe(c); }
    disconnect() { pusher.disconnect(); }
  },
}));
import { assinar, aoMudarConexao, _zerarPusherCompartilhado } from "./pusherCompartilhado";

describe("#988 · só emoji fica grande", () => {
  it("de 1 a 3 emojis (com tom de pele, bandeira e família contam como um)", () => {
    expect(emojisSoltos("😂")).toEqual(["😂"]);
    expect(emojisSoltos(" 👍🏽 ❤️ ")).toEqual(["👍🏽", "❤️"]);
    expect(emojisSoltos("🇧🇷")).toEqual(["🇧🇷"]);
    expect(emojisSoltos("👨‍👩‍👧")).toHaveLength(1);
  });
  it("mais de 3, ou com texto, ou número/símbolo comum: fica no balão", () => {
    expect(emojisSoltos("😂😂😂😂")).toEqual([]);
    expect(MAX_EMOJIS_GRANDES).toBe(3);
    expect(emojisSoltos("ok 😂")).toEqual([]);
    expect(emojisSoltos("123")).toEqual([]);
    expect(emojisSoltos("#")).toEqual([]);
    expect(emojisSoltos("")).toEqual([]);
  });
});

describe("#988 · blocos de mensagens seguidas", () => {
  const m = (autorId: string, minutos: number, autorTipo = "humano") => ({ id: `${autorId}${minutos}`, autorId, autorTipo, createdAt: new Date(Date.UTC(2026, 11, 19, 10, minutos)).toISOString() });
  it("mesma pessoa e pouco tempo continuam; outra pessoa, aviso do sistema ou pausa longa começam outro", () => {
    expect(continuaBloco(m("a", 0), m("a", 1))).toBe(true);
    expect(continuaBloco(m("a", 0), m("b", 1))).toBe(false);
    expect(continuaBloco(m("a", 0), m("a", 1, "sistema"))).toBe(false);
    expect(continuaBloco(m("a", 0), m("a", PAUSA_NOVO_BLOCO_MS / 60_000))).toBe(false);
    expect(continuaBloco(undefined, m("a", 1))).toBe(false);
  });
  it("a posição e os cantos (classes escritas por inteiro para o Tailwind gerar)", () => {
    expect(posicaoNoBloco(true, true)).toBe("sozinha");
    expect(posicaoNoBloco(true, false)).toBe("primeira");
    expect(posicaoNoBloco(false, false)).toBe("meio");
    expect(posicaoNoBloco(false, true)).toBe("ultima");
    expect(cantosDaBolha("sozinha", true)).toBe("rounded-br-md");
    expect(cantosDaBolha("meio", false)).toBe("rounded-l-md");
    expect(cantosDaBolha("ultima", true)).toBe("rounded-tr-md");
    const fonte = readFileSync(join(__dirname, "sequencia.ts"), "utf8");
    for (const c of ["rounded-br-md", "rounded-bl-md", "rounded-r-md", "rounded-l-md", "rounded-tr-md", "rounded-tl-md"]) expect(fonte).toContain(`"${c}"`);
  });
});

describe("#988 · prévia de link", () => {
  it("acha o primeiro link público da mensagem; endereço interno não conta", () => {
    expect(linkDaMensagem("olha https://exemplo.com.br/a?b=1 e https://outro.com")).toBe("https://exemplo.com.br/a?b=1");
    expect(linkDaMensagem("sem link")).toBeNull();
    expect(linkDaMensagem("http://127.0.0.1:3000/admin")).toBeNull();
    expect(linkDaMensagem("http://localhost/x")).toBeNull();
  });
  it("lê og:title, site, descrição e imagem (absoluta); entidades desfeitas", () => {
    const html = `<html><head><title>Fallback</title>
      <meta content="Como &amp; estudar" property="og:title"><meta property="og:site_name" content="Exemplo">
      <meta name="description" content="Um guia &quot;curto&quot;"><meta property="og:image" content="/capa.png"></head></html>`;
    expect(lerPrevia(html, "https://www.exemplo.com.br/artigo")).toEqual({
      url: "https://www.exemplo.com.br/artigo", site: "Exemplo", titulo: "Como & estudar", descricao: 'Um guia "curto"', imagem: "https://www.exemplo.com.br/capa.png",
    });
  });
  it("sem og:title usa o <title>; sem nome do site usa o endereço sem www; imagem javascript: fica de fora", () => {
    const p = lerPrevia(`<title> Só o título </title><meta property="og:image" content="javascript:alert(1)">`, "https://www.site.org/x");
    expect(p).toMatchObject({ titulo: "Só o título", site: "site.org", imagem: null, descricao: null });
  });
  it("sem título nenhum: sem prévia", () => {
    expect(lerPrevia("<html><body>oi</body></html>", "https://a.com")).toBeNull();
  });
  it("o servidor não busca endereço interno (nem página, nem imagem)", async () => {
    const f = vi.fn();
    vi.stubGlobal("fetch", f);
    expect(await previaDoLink("http://127.0.0.1/")).toBeNull();
    expect(await previaDoLink("http://169.254.169.254/latest/meta-data")).toBeNull();
    expect(await imagemDoLink("http://10.0.0.1/a.png")).toBeNull();
    expect(f).not.toHaveBeenCalled();
    vi.unstubAllGlobals();
  });
});

describe("#988 · uma conexão do Pusher para as Mensagens", () => {
  beforeEach(() => {
    vi.stubEnv("NEXT_PUBLIC_PUSHER_KEY", "k"); vi.stubEnv("NEXT_PUBLIC_PUSHER_CLUSTER", "sa1");
    _zerarPusherCompartilhado();
    for (const k of ["subscribe", "unsubscribe", "disconnect", "bind", "unbind"] as const) pusher[k].mockClear();
    pusher.conn.length = 0; pusher.criados = 0;
  });
  afterEach(() => { vi.unstubAllEnvs(); });

  it("duas assinaturas usam a mesma conexão; o canal só sai quando ninguém mais usa; nunca desliga a conexão", () => {
    const f1 = vi.fn(), f2 = vi.fn();
    const sair1 = assinar("private-canal-x", [["ev", f1]]);
    const sair2 = assinar("private-canal-x", [["ev", f2]]);
    const sair3 = assinar("private-canal-y", [["ev", f1]]);
    expect(pusher.criados).toBe(1);
    sair1();
    expect(pusher.unbind).toHaveBeenCalledWith("ev", f1);
    expect(pusher.unsubscribe).not.toHaveBeenCalled();
    sair2(); sair2();
    expect(pusher.unsubscribe).toHaveBeenCalledTimes(1);
    expect(pusher.unsubscribe).toHaveBeenCalledWith("private-canal-x");
    sair3();
    expect(pusher.disconnect).not.toHaveBeenCalled();
  });

  it("avisa quando a conexão cai e quando volta (o 'connecting' do começo não conta)", () => {
    const fn = vi.fn();
    const sair = aoMudarConexao(fn);
    const [[ev, mudar]] = pusher.conn as [[string, (s: { current: string }) => void]];
    expect(ev).toBe("state_change");
    mudar({ current: "connecting" });
    expect(fn).not.toHaveBeenCalled();
    mudar({ current: "unavailable" });
    expect(fn).toHaveBeenLastCalledWith(true);
    mudar({ current: "connected" });
    expect(fn).toHaveBeenLastCalledWith(false);
    sair();
  });

  it("sem as chaves do Pusher: nada conecta e as funções não quebram", () => {
    vi.unstubAllEnvs();
    vi.stubEnv("NEXT_PUBLIC_PUSHER_KEY", "");
    _zerarPusherCompartilhado();
    expect(() => assinar("c", [["ev", vi.fn()]])()).not.toThrow();
    expect(() => aoMudarConexao(vi.fn())()).not.toThrow();
    expect(pusher.criados).toBe(0);
  });
});

describe("#988 · detalhes da lista", () => {
  const ag = (chave: string, min: number | null, fixada = false): ItemLista => ({ id: `id-${chave}`, tipo: "agente", chave, titulo: chave, avatar: null, naoLidas: 0, fixada, ultima: min === null ? null : { texto: "x", em: new Date(Date.UTC(2026, 11, 19, 10, min)).toISOString(), autorNome: chave } });
  it("Agentes com conversa: a mais recente primeiro", () => {
    const { agentes } = separarFixadas([], [ag("zaeon", 1), ag("aura", 30), ag("ada", 10), ag("fixo", 50, true)]);
    expect(agentes.map((a) => a.chave)).toEqual(["aura", "ada", "zaeon"]);
  });
  it("a prévia não mostra as marcas de Markdown", () => {
    expect(textoDaPrevia("**Resumo:** a fotossíntese é *muito* importante")).toBe("Resumo: a fotossíntese é muito importante");
    expect(semMarkdown("# Título\n- item\n> citação")).toBe("Título item citação");
    expect(semMarkdown("Veja [o artigo](https://x.com) e `codigo`")).toBe("Veja o artigo e codigo");
    expect(semMarkdown("snake_case_nome e 2 * 3 * 4")).toBe("snake_case_nome e 2 * 3 * 4");
  });
});

describe("#988 · P2: seletor de data com número não funciona no navegador", () => {
  // `data-[escondido=1]` vira `[data-escondido=1]`, que o CSS joga fora (o valor precisa de aspas ou começar com letra).
  // Foi por isso que o selo do dia nunca sumia. Esta varredura impede que volte nas Mensagens.
  const arquivos = (dir: string): string[] => readdirSync(dir).flatMap((n) => {
    const p = join(dir, n);
    return statSync(p).isDirectory() ? arquivos(p) : /\.tsx?$/.test(n) && !/\.test\./.test(n) ? [p] : [];
  });
  it("nenhuma classe `data-[x=<número>]` em components/mensagens e lib/mensagens", () => {
    const raiz = join(__dirname, "..", "..");
    const ruins = [...arquivos(join(raiz, "components", "mensagens")), ...arquivos(join(raiz, "lib", "mensagens"))]
      .filter((f) => /data-\[[\w-]+=\d/.test(readFileSync(f, "utf8")));
    expect(ruins).toEqual([]);
  });
});
