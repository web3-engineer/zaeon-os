// PRÉVIA LOCAL do CONSELHO (dados de mentira, sem login, sem banco, sem modelo): a Ficha do Estudo e o
// conselho montado de 3 temas fixos. A Ficha passa por `normalizarFicha` e o conselho por `montarConselho`,
// como em produção; só a resposta do modelo é fixa (lib/conselho/exemplo.ts).
import { conselhosDeExemplo } from "@/lib/conselho/exemplo";
import { rosterBase } from "@/lib/agents/roster";
import PreviaAoVivo from "@/components/estudo/conselho/PreviaAoVivo";
import { CSS } from "@/components/estudo/estilo";

export const dynamic = "force-static";

const COR = { fundo: "#05060c", cartao: "rgba(16,20,34,.85)", borda: "rgba(255,255,255,.12)", fraco: "rgba(255,255,255,.62)", ouro: "#ffd36b" };

export default function PreviaConselho() {
  const roster = new Map(rosterBase().map((a) => [a.agentKey, a]));
  const pi = roster.get("zaeon");
  return (
    <main className="dark" style={{ minHeight: "100vh", background: COR.fundo, color: "#fff", padding: "32px 24px", fontFamily: "var(--font-space), system-ui, sans-serif" }}>
      <h1 style={{ fontSize: 22, fontWeight: 600 }}>Conselho de Especialistas · prévia</h1>
      <p style={{ color: COR.fraco, fontSize: 14, marginTop: 4, maxWidth: 760 }}>
        Três temas fixos, com a resposta de um modelo de mentira. Cada estudo é ligado a uma referência e ganha um conselho diferente.
        Quem conduz é sempre {pi?.nome ?? "Zaeon"}.
      </p>
      {/* C7: o painel da Sala com eventos simulados (o mesmo componente e o mesmo redutor; só o fio é de mentira) */}
      <style dangerouslySetInnerHTML={{ __html: CSS }} />
      <h2 style={{ fontSize: 15, fontWeight: 600, marginTop: 24 }}>O painel na Sala de Estudos (eventos simulados)</h2>
      <div style={{ marginTop: 10, maxWidth: 920 }}>
        <PreviaAoVivo
          pi={{ agentKey: "zaeon", nome: pi?.nome ?? "Zaeon", avatar: pi?.avatarPadrao ?? null }}
          membros={conselhosDeExemplo()[0].membros.map((m) => ({ agentKey: m.agentKey, nome: roster.get(m.agentKey)?.nome ?? m.agentKey, avatar: roster.get(m.agentKey)?.avatarPadrao ?? null, papel: m.papel, rotulo: m.rotulo }))}
        />
      </div>
      <h2 style={{ fontSize: 15, fontWeight: 600, marginTop: 28 }}>A Ficha e o conselho de cada tema</h2>
      <div style={{ display: "grid", gap: 20, gridTemplateColumns: "repeat(auto-fit, minmax(340px, 1fr))", marginTop: 10 }}>
        {conselhosDeExemplo().map((c) => (
          <section key={c.tema} data-conselho style={{ background: COR.cartao, border: `1px solid ${COR.borda}`, borderRadius: 18, padding: 20 }}>
            <h2 style={{ fontSize: 17, fontWeight: 600 }}>{c.tema}</h2>
            <p style={{ color: COR.ouro, fontSize: 12.5, marginTop: 4 }}>Referência: {c.refs.map((r) => r.nome).join(" · ")}</p>

            <h3 style={{ fontSize: 12, letterSpacing: ".08em", textTransform: "uppercase", color: COR.fraco, marginTop: 16 }}>Lado acadêmico</h3>
            <dl style={{ fontSize: 13.5, lineHeight: 1.5, marginTop: 6 }}>
              <Linha t="Área" v={[c.ficha.academico.area, c.ficha.academico.subarea].filter(Boolean).join(" · ")} />
              <Linha t="Conceitos" v={c.ficha.academico.conceitos.join(", ")} />
              <Linha t="Pergunta" v={c.ficha.academico.pergunta} />
              <Linha t="Estado da arte" v={c.ficha.academico.estadoDaArte.length ? c.ficha.academico.estadoDaArte.map((f) => `${f.titulo}${f.ano ? ` (${f.ano})` : ""}`).join("; ") : "nenhuma fonte conferida"} />
              <Linha t="Lacuna" v={c.ficha.academico.lacuna} />
            </dl>

            <h3 style={{ fontSize: 12, letterSpacing: ".08em", textTransform: "uppercase", color: COR.fraco, marginTop: 14 }}>Lado prático</h3>
            <dl style={{ fontSize: 13.5, lineHeight: 1.5, marginTop: 6 }}>
              <Linha t="Problema" v={c.ficha.pratico.problema} />
              <Linha t="Para quem" v={c.ficha.pratico.publico} />
              <Linha t="Pode virar" v={c.ficha.pratico.podeVirar} />
              <Linha t="Inovação" v={c.ficha.pratico.inovacao} />
              <Linha t="Menor passo" v={c.ficha.pratico.menorPasso} />
            </dl>
            {c.ficha.hipoteses.length > 0 && (
              <p style={{ fontSize: 12.5, color: COR.fraco, marginTop: 10 }}>Hipóteses (sem fonte): {c.ficha.hipoteses.join("; ")}</p>
            )}

            <h3 style={{ fontSize: 12, letterSpacing: ".08em", textTransform: "uppercase", color: COR.fraco, marginTop: 16 }}>
              Conselho ({c.membros.length} especialistas + quem conduz)
            </h3>
            <ul style={{ listStyle: "none", padding: 0, margin: "8px 0 0", display: "grid", gap: 8 }}>
              {c.membros.map((m) => {
                const a = roster.get(m.agentKey);
                return (
                  <li key={m.papel} data-membro={m.papel} style={{ display: "flex", alignItems: "center", gap: 10 }}>
                    <span aria-hidden style={{ width: 34, height: 34, borderRadius: "50%", overflow: "hidden", flex: "none", border: `1px solid ${COR.borda}`, display: "grid", placeItems: "center", background: "#141a2c", fontSize: 13 }}>
                      {a?.avatarPadrao ? <img src={a.avatarPadrao} alt="" width={34} height={34} style={{ objectFit: "cover", width: "100%", height: "100%" }} /> : (a?.nome ?? m.agentKey).slice(0, 1)}
                    </span>
                    <span style={{ fontSize: 13.5 }}>
                      <strong style={{ fontWeight: 600 }}>{a?.nome ?? m.agentKey}</strong>
                      <span style={{ color: COR.fraco }}> · {m.rotulo}{m.tier === "forte" ? " · modelo forte" : ""}</span>
                    </span>
                  </li>
                );
              })}
            </ul>
          </section>
        ))}
      </div>
    </main>
  );
}

function Linha({ t, v }: { t: string; v: string }) {
  return (
    <div style={{ display: "flex", gap: 8 }}>
      <dt style={{ color: COR.fraco, minWidth: 104, flex: "none" }}>{t}</dt>
      <dd style={{ margin: 0 }}>{v || "—"}</dd>
    </div>
  );
}
