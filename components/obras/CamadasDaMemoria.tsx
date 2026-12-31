"use client";
/**
 * AS CAMADAS DA MEMÓRIA, dentro de "Ver detalhes": o que a IA sabe sobre a pessoa, o que mais pesa em cada assunto,
 * o que entrou em cada dia e a reflexão sobre um assunto (o que juntar, o que se opõe). Tudo fechado até a pessoa
 * abrir; tocar numa memória abre o neurônio dela, onde dá para corrigir ou esquecer. Nada aqui chama modelo.
 */
import { useMemo, useState } from "react";
import { NOME_TIPO } from "@/lib/agent/memory-regra";
import { camadaDiaria, oQueSeiSobreVoce, refletir, resumoCentral } from "@/lib/obras/cuidar";
import type { GrafoDaMemoria } from "@/lib/obras/grafo";
import { T } from "./estilo";

const corta = (t: string, max = 120) => (t.length > max ? `${t.slice(0, max - 1).trimEnd()}…` : t);
const LINHA = { background: "none", border: 0, padding: 0, color: T.suave, fontSize: 13, textAlign: "left", lineHeight: 1.4, cursor: "pointer" } as const;
const NOTA = { margin: "6px 0 0", fontSize: 12.5, color: T.fraca, lineHeight: 1.45 } as const;
const LISTA = { listStyle: "none", margin: "6px 0 0", padding: 0, display: "grid", gap: 6 } as const;
const SUB = { margin: "10px 0 0", fontSize: 12.5, color: T.fraca } as const;
const diaPorExtenso = (d: string) => new Date(`${d}T12:00:00Z`).toLocaleDateString("pt-BR", { day: "numeric", month: "long", timeZone: "UTC" });

export default function CamadasDaMemoria({ grafo, aoAbrir }: { grafo: GrafoDaMemoria; aoAbrir: (id: string) => void }) {
  const sobre = useMemo(() => oQueSeiSobreVoce(grafo), [grafo]);
  const centro = useMemo(() => resumoCentral(grafo), [grafo]);
  const dias = useMemo(() => camadaDiaria(grafo, 14), [grafo]);
  const [assunto, setAssunto] = useState("");
  const [pedido, setPedido] = useState("");
  const r = useMemo(() => (pedido ? refletir(grafo, pedido) : null), [grafo, pedido]);
  const texto = (id: string) => grafo.neuronios.find((n) => n.id === id)?.texto ?? "";
  const Item = ({ id }: { id: string }) => <li><button type="button" onClick={() => aoAbrir(id)} style={LINHA}>{corta(texto(id))}</button></li>;

  return (
    <section aria-label="Camadas da memória" style={{ margin: "0 0 18px", paddingBottom: 16, borderBottom: `1px solid ${T.linha}` }}>
      <details>
        <summary style={{ cursor: "pointer", fontSize: 13.5 }}>O que sei sobre você</summary>
        {sobre.length ? sobre.map((g) => (
          <div key={g.tipo}><p style={SUB}>{NOME_TIPO[g.tipo]}</p><ul style={LISTA}>{g.memorias.map((m) => <Item key={m.id} id={m.id} />)}</ul></div>
        )) : <p style={NOTA}>Ainda não guardei nada que você tenha dito sobre si nas conversas.</p>}
        {sobre.length ? <p style={NOTA}>Toque numa linha para corrigir ou esquecer.</p> : null}
      </details>

      <details style={{ margin: "10px 0 0" }}>
        <summary style={{ cursor: "pointer", fontSize: 13.5 }}>O que mais pesa em cada assunto</summary>
        {centro.length ? centro.map((c) => (
          <div key={c.assunto}><p style={SUB}>{c.nome}</p><ul style={LISTA}>{c.memorias.map((m) => <Item key={m.id} id={m.id} />)}</ul></div>
        )) : <p style={NOTA}>Nada por aqui ainda.</p>}
      </details>

      <details style={{ margin: "10px 0 0" }}>
        <summary style={{ cursor: "pointer", fontSize: 13.5 }}>Por dia</summary>
        {dias.length ? <ul style={LISTA}>{dias.map((d) => (
          <li key={d.dia}>
            <button type="button" onClick={() => aoAbrir(d.memorias[0])} style={LINHA}>{diaPorExtenso(d.dia)}: {d.memorias.length} {d.memorias.length === 1 ? "memória" : "memórias"}</button>
            <span style={{ display: "block", fontSize: 12, color: T.fraca }}>{corta(d.assuntos.join(", "), 90)}{d.conferidas ? `. ${d.conferidas} ${d.conferidas === 1 ? "conferida" : "conferidas"} em obra` : ""}</span>
          </li>
        ))}</ul> : <p style={NOTA}>As memórias guardadas não têm data.</p>}
      </details>

      <details style={{ margin: "10px 0 0" }}>
        <summary style={{ cursor: "pointer", fontSize: 13.5 }}>Refletir sobre um assunto</summary>
        <form onSubmit={(ev) => { ev.preventDefault(); setPedido(assunto.trim()); }} style={{ margin: "8px 0 0", display: "flex", gap: 8 }}>
          <input aria-label="Assunto" value={assunto} onChange={(ev) => setAssunto(ev.target.value)} placeholder="Ex.: pressão arterial" maxLength={80}
            style={{ flex: 1, minWidth: 0, borderRadius: 999, border: `1px solid ${T.linha}`, background: "rgba(255,255,255,0.04)", color: T.tinta, padding: "6px 12px", font: "inherit", fontSize: 13 }} />
          <button type="submit" style={{ border: `1px solid ${T.linha}`, borderRadius: 999, background: "rgba(255,255,255,0.1)", color: T.tinta, padding: "6px 14px", fontSize: 13, cursor: "pointer" }}>Refletir</button>
        </form>
        <div aria-live="polite">
          {r && !r.sobre.length ? <p style={NOTA}>Nenhuma memória fala disso. Tente outra palavra.</p> : null}
          {r && r.sobre.length ? (
            <>
              <p style={NOTA}>{r.sobre.length} {r.sobre.length === 1 ? "memória fala" : "memórias falam"} disso. {r.semObra.length} sem obra por trás.</p>
              {r.conflitos.length ? <><p style={SUB}>Parecem se opor</p><ul style={LISTA}>{r.conflitos.slice(0, 6).map((c) => (
                <li key={c.a + c.b} style={{ display: "grid", gap: 4 }}><button type="button" onClick={() => aoAbrir(c.a)} style={LINHA}>{corta(texto(c.a))}</button><button type="button" onClick={() => aoAbrir(c.b)} style={LINHA}>{corta(texto(c.b))}</button></li>
              ))}</ul></> : null}
              {r.juntar.length ? <><p style={SUB}>Dizem quase o mesmo</p><ul style={LISTA}>{r.juntar.slice(0, 6).flatMap((g) => g.map((id) => <Item key={id} id={id} />))}</ul></> : null}
              {!r.conflitos.length && !r.juntar.length ? <p style={NOTA}>Nada para juntar e nada em conflito.</p> : null}
              <p style={NOTA}>Achado pelas palavras das memórias, não por leitura.</p>
            </>
          ) : null}
        </div>
      </details>
    </section>
  );
}
