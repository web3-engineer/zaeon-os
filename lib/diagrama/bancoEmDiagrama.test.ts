import { describe, expect, it } from "vitest";
import { alturaDaTabela, arrumar, lerSql, paraMermaid, paraSvg, resumoDoBanco } from "./bancoEmDiagrama";

const SQL = `
-- loja
CREATE TABLE clientes (
  id SERIAL PRIMARY KEY,
  nome VARCHAR(120) NOT NULL, -- com vírgula, no comentário
  email TEXT UNIQUE
);
CREATE TABLE IF NOT EXISTS "public"."pedidos" (
  id BIGINT NOT NULL,
  cliente_id INT NOT NULL REFERENCES clientes(id) ON DELETE CASCADE,
  total NUMERIC(10, 2) DEFAULT 0,
  obs TEXT DEFAULT 'a; b, (c',
  CONSTRAINT pk_pedidos PRIMARY KEY (id),
  CHECK (total >= 0)
);
/* itens */
create table itens (pedido_id bigint, produto_id int, qtd int not null, primary key (pedido_id, produto_id), foreign key (pedido_id) references pedidos (id));
ALTER TABLE itens ADD CONSTRAINT fk_prod FOREIGN KEY (produto_id) REFERENCES produtos(id);
CREATE INDEX i ON pedidos (cliente_id);
INSERT INTO clientes VALUES (1, 'a;b', 'x');
`;
describe("banco de dados em diagrama", () => {
  it("lê tabelas, colunas, chaves e ligações, sem tropeçar em comentário, aspas e parênteses", () => {
    const { banco, avisos } = lerSql(SQL);
    expect(banco.tabelas.map((t) => t.nome)).toEqual(["clientes", "pedidos", "itens"]);
    expect(banco.tabelas[0].colunas).toEqual([{ nome: "id", tipo: "SERIAL", chave: true, obrigatoria: false }, { nome: "nome", tipo: "VARCHAR(120)", chave: false, obrigatoria: true }, { nome: "email", tipo: "TEXT", chave: false, obrigatoria: false }]);
    expect(banco.tabelas[1].colunas.map((c) => `${c.nome}:${c.tipo}:${c.chave ? "k" : ""}`)).toEqual(["id:BIGINT:k", "cliente_id:INT:", "total:NUMERIC(10, 2):", "obs:TEXT:"]);
    expect(banco.tabelas[2].colunas.filter((c) => c.chave).map((c) => c.nome)).toEqual(["pedido_id", "produto_id"]);
    expect(banco.relacoes).toEqual([{ de: "pedidos", coluna: "cliente_id", para: "clientes" }, { de: "itens", coluna: "pedido_id", para: "pedidos" }]);
    expect(avisos).toEqual(["2 comandos ficaram de fora: só a criação de tabelas e as chaves estrangeiras são lidas.", "A ligação de itens.produto_id para produtos ficou de fora: uma das tabelas não está no texto."]);
    expect(resumoDoBanco(banco)).toBe("3 tabelas, 10 colunas e 2 ligações.");
  });
  it("texto sem tabela, tabela repetida e nomes entre crases e colchetes", () => {
    expect(lerSql("select 1").banco.tabelas).toEqual([]); expect(resumoDoBanco(lerSql("").banco)).toBe("Nenhuma tabela lida ainda."); expect(lerSql("select 1; ").avisos).toEqual(["1 comando ficou de fora: só a criação de tabelas e as chaves estrangeiras são lidas."]);
    const r = lerSql("create table `a` (`x` int primary key); create table [dbo].[b] ([y] int, [a_x] int references `a`(`x`)); create table a (z int);");
    expect(r.banco.tabelas.map((t) => `${t.nome}:${t.colunas.map((c) => c.nome).join(",")}`)).toEqual(["a:x", "b:y,a_x"]); expect(r.banco.relacoes).toEqual([{ de: "b", coluna: "a_x", para: "a" }]); expect(r.avisos).toEqual(["A tabela a aparece mais de uma vez: fiquei com a primeira."]);
    expect(resumoDoBanco(r.banco)).toBe("2 tabelas, 3 colunas e 1 ligação.");
    const n = lerSql('create table "minha tabela" ("nota <máx>" int not null, "a.b" text, [com espaço] int references "minha tabela"("nota <máx>"));').banco; // nome entre aspas pode ter espaço, ponto e sinal
    expect(n.tabelas[0].nome).toBe("minha tabela"); expect(n.tabelas[0].colunas.map((c) => `${c.nome}:${c.tipo}`)).toEqual(["nota <máx>:int", "a.b:text", "com espaço:int"]); expect(n.relacoes).toEqual([{ de: "minha tabela", coluna: "com espaço", para: "minha tabela" }]);
    expect(paraMermaid(n)).toContain("  minha_tabela {\n    int nota__máx_\n"); expect(paraSvg(n)).toContain("nota &lt;máx&gt;");
  });
  it("sai em Mermaid (erDiagram) com chave e chave estrangeira marcadas", () => {
    expect(paraMermaid(lerSql(SQL).banco)).toBe(`erDiagram
  clientes {
    SERIAL id PK
    VARCHAR_120_ nome
    TEXT email
  }
  pedidos {
    BIGINT id PK
    INT cliente_id FK
    NUMERIC_10__2_ total
    TEXT obs
  }
  itens {
    bigint pedido_id PK
    int produto_id PK
    int qtd
  }
  pedidos }o--|| clientes : "cliente_id"
  itens }o--|| pedidos : "pedido_id"
`);
  });
  it("arruma em filas de três e desenha um SVG com texto escapado", () => {
    const b = lerSql("create table a (x int); create table b (x int, y int, z int); create table c (x int); create table d (a_x int references a(x), n text);").banco;
    const { caixas, l, a } = arrumar(b);
    expect(caixas.map((c) => `${c.nome}@${c.x},${c.y}`)).toEqual(["a@30,30", "b@330,30", "c@630,30", "d@30,188"]); expect(alturaDaTabela(b.tabelas[1])).toBe(98); expect([l, a]).toEqual([890, 296]);
    const svg = paraSvg(b); expect(svg.startsWith('<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 890 296"')).toBe(true); expect(svg.match(/<path d="M/g)!.length).toBe(1 + 1); // a ponta da seta e uma ligação
    const feio = paraSvg({ tabelas: [{ nome: "t<&>", colunas: [{ nome: 'c"', tipo: "x<y", chave: true, obrigatoria: false }] }], relacoes: [] }); expect(feio).toContain("t&lt;&amp;&gt;"); expect(feio).toContain("c&quot; (chave)"); expect(feio).toContain("x&lt;y"); expect(feio).not.toContain("t<&>");
    const larga = { tabelas: [{ nome: "g", colunas: Array.from({ length: 20 }, (_, i) => ({ nome: `c${i}`, tipo: "int", chave: false, obrigatoria: false })) }], relacoes: [] }; expect(paraSvg(larga)).toContain("mais 6 colunas"); expect(alturaDaTabela(larga.tabelas[0])).toBe(30 + 15 * 20 + 8);
  });
});
