/**
 * app/api/agentic/run/route.ts — A PORTA do agente de navegador (F8).
 *
 * O módulo `lib/agent/agentic.ts` (#698) subiu sem caller: `AGENTIC_MODE=1` não fazia nada, porque
 * ninguém chamava `runAgentic`. Esta é a entrada, e ela é a mais estreita que ainda serve pra algo:
 *
 *   admin (fundador/super_admin) · flag ON · allowlist do Leitor · Chromium headless · SOMENTE LEITURA
 *
 * ⟦LER É O PADRÃO; AGIR É PEDIDO DA PESSOA, TAREFA A TAREFA⟧
 *
 * Sem `agir` no corpo, nada mudou: não passamos `approve`, o plano só aceita leitura, o driver recusa
 * click/type e a sessão do container só emite GET. São travas independentes e nenhuma depende do modelo.
 *
 * Com `agir: true` (a caixa "Deixar clicar e digitar nesta tarefa" do cockpit), a pessoa autoriza AQUELA
 * tarefa: o plano aceita click/type, a sessão do container é aberta para agir e o `approve` devolve sim.
 * O que continua valendo mesmo assim, fora do alcance do modelo:
 *   - campo de senha, código ou cartão: o laço troca por "sua vez" e o container recusa (`campo_sensivel`);
 *   - a sessão nasce vazia (sem cookie, sem login) e morre no fim: o agente age como visitante anônimo;
 *   - todo clique e todo texto digitado voltam em `passos`, para a pessoa ver o que foi feito;
 *   - só com o container (`AGENTE_URL`): o Chromium de dentro do web segue somente leitura;
 *   - `AGENTE_ESCRITA=0` desliga tudo isso sem mexer no código.
 *
 * `execMode` fica em "guiado" SEMPRE: quem libera a escrita é o `agir` da requisição, nunca o modelo.
 */
import { NextResponse } from "next/server";
import { assertAdmin } from "@/lib/admin/assertAdmin";
import { agenticEnabled, runAgentic, type AgenticEvent } from "@/lib/agent/agentic";
import {
  agenteFaltando,
  agenteUrl,
  allowDoAgente,
  orcamentoDoAgente, escritaDoAgenteLigada } from "@/lib/agent/navegadorPolitica";
import { lerPlanoDoAgente, sistemaDoPlano } from "@/lib/agent/navegadorPlano";
import {
  MAX_RESULTADOS,
  SISTEMA_DA_SINTESE,
  type Leitura as LeituraDaSintese,
  type Sintese,
  lerSintese,
  promptDaSintese,
  promptDoPlanoComBusca,
  termoDeBusca,
  urlNaInstrucao,
} from "@/lib/agent/navegadorPesquisa";
import { type WebResult, webSearch } from "@/lib/search/web";
import { caminhoDoChromium } from "@/lib/agent/navegadorServidor";
import { abrirDriverDoAgente } from "@/lib/agent/navegadorRemoto";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

/**
 * UM run por processo QUANDO O CHROMIUM É LOCAL (F8): lançar navegador dentro do `web` custa a
 * memória de quem serve o site, e dois duplo-cliques abririam dois.
 *
 * F9 · com o container dedicado (`AGENTE_URL`) a trava NÃO se aplica: lá o teto é do próprio
 * serviço (`MAX_SESSOES = 2` em services/agente-navegador/sessoes.mjs), que é quem conhece a
 * memória dele. Manter a trava do web aqui seria o web limitando um recurso que não é dele — e o
 * dono ficaria com "ocupado" em um container com sessão livre.
 */
let rodandoLocal = false;

const MAX_INSTRUCAO = 2_000;

export async function POST(req: Request) {
  const adm = await assertAdmin();
  if (!adm.ok) return NextResponse.json({ erro: "nao_autorizado" }, { status: adm.status });

  // F10 · UMA só definição de "o que falta": `agenteFaltando` já sabe que, com o container, o
  // Chromium do web é irrelevante, e que serviço externo sem token é falta. A versão anterior
  // barrava em `!temChromium` mesmo usando o container — defeito meu da F9, que eu havia corrigido
  // no `agenteFaltando` e esquecido AQUI. Duas definições, e a que ficou velha era a que negava.
  const faltando = agenteFaltando(process.env, !!caminhoDoChromium());
  if (!agenticEnabled() || faltando.length) {
    // Diz o que falta pelo NOME (nunca o valor) — mesma regra do recibo do deploy.
    return NextResponse.json({ erro: "agente_indisponivel", faltando }, { status: 503 });
  }

  const allow = allowDoAgente();

  let corpo: { instrucao?: unknown; agir?: unknown };
  try { corpo = (await req.json()) as { instrucao?: unknown; agir?: unknown }; } catch { corpo = {}; }
  const instrucao = String(corpo.instrucao ?? "").trim().slice(0, MAX_INSTRUCAO);
  if (!instrucao) return NextResponse.json({ erro: "instrucao_vazia" }, { status: 400 });

  const remoto = !!agenteUrl();
  const agir = corpo.agir === true;
  if (agir && !remoto) return NextResponse.json({ erro: "agir_exige_container", faltando: ["AGENTE_URL"] }, { status: 400 });
  if (agir && !escritaDoAgenteLigada()) return NextResponse.json({ erro: "escrita_desligada", faltando: ["AGENTE_ESCRITA"] }, { status: 400 });
  if (!remoto) {
    if (rodandoLocal) return NextResponse.json({ erro: "ocupado" }, { status: 429 });
    rodandoLocal = true;
  }
  const { maxPassos, maxMs } = orcamentoDoAgente(remoto);

  const eventos: AgenticEvent[] = [];
  let driver: Awaited<ReturnType<typeof abrirDriverDoAgente>>["driver"] | null = null;

  try {
    // ── BUSCAR (F10) ───────────────────────────────────────────────────────────────
    // Só busca quando a instrução NÃO traz endereço: "abra tal página" é pedido de abrir, e gastar
    // uma busca ali seria latência sem ganho. Busca que falha NÃO derruba o turno — o plano segue
    // sem resultados e o prompt diz que não houve, em vez de o modelo inventar endereço.
    const alvoDireto = urlNaInstrucao(instrucao);
    let resultados: WebResult[] = [];
    if (!alvoDireto) {
      const b = await webSearch(termoDeBusca(instrucao), { max: MAX_RESULTADOS }).catch(
        () => ({ ok: false }) as const,
      );
      if (b.ok) resultados = b.results;
    }

    // ── planejar (modelo) ──────────────────────────────────────────────────────────
    const { llmJson } = await import("@/lib/scholar/llm");
    let bruto: unknown;
    try {
      bruto = await llmJson<unknown>(sistemaDoPlano(maxPassos, agir), promptDoPlanoComBusca(instrucao, resultados), {
        temperature: 0,
        timeoutMs: 30_000,
        ctx: { agentKey: "aura", surface: "admin" },
      });
    } catch (e) {
      return NextResponse.json(
        { erro: "falha_ao_planejar", detalhe: String((e as Error)?.message ?? e).slice(0, 300) },
        { status: 502 },
      );
    }

    const plano = lerPlanoDoAgente(bruto, maxPassos, agir);
    if (!plano.acoes.length) {
      // Não é erro: é o caso em que a tarefa exige o que esta porta não faz. Dizer isso é melhor
      // que abrir um navegador pra nada e devolver "pronto".
      return NextResponse.json({
        ok: false, stop: "blocked", passos: [], leituras: [],
        recusadas: plano.recusadas, allow, onde: remoto ? "container" : "web", resultados,
        motivo: "o plano não tinha nenhum passo executável nesta porta", agiu: agir,
      });
    }

    // ── navegar (lendo; e agindo, só quando a pessoa pediu nesta tarefa) ──────────────────
    driver = (await abrirDriverDoAgente({ allow, escrita: agir })).driver;

    const r = await runAgentic(
      instrucao,
      {
        driver,
        plan: async () => plano.acoes,
        // sem `agir` o approve fica AUSENTE (escrita morre em "denied"); com `agir`, é a pessoa quem liberou
        ...(agir ? { approve: async () => true } : {}),
        emit: (ev) => { if (eventos.length < 200) eventos.push(ev); },
      },
      { execMode: "guiado", maxSteps: maxPassos, maxDurationMs: maxMs },
    );

    // ── SINTETIZAR (F10) ───────────────────────────────────────────────────────────
    // Sem isto a página devolve texto cru de páginas e chama isso de pesquisa. A síntese é o que
    // transforma leitura em resposta — e `lerSintese` PODA fontes inventadas contra o que foi
    // realmente lido, porque aparência de lastro sem lastro é o defeito caro deste caminho.
    const urlsLidas = eventos
      .filter((e) => e.action?.kind === "navigate" && e.action.url)
      .map((e) => String(e.action!.url));
    let sintese: Sintese | null = null;
    if (r.readings.length) {
      const leituras: LeituraDaSintese[] = r.readings.map((texto, i) => ({
        url: urlsLidas[i] ?? urlsLidas[urlsLidas.length - 1] ?? "",
        texto,
      }));
      try {
        const cru = await llmJson<unknown>(SISTEMA_DA_SINTESE, promptDaSintese(instrucao, leituras), {
          temperature: 0.2, timeoutMs: 45_000, ctx: { agentKey: "aura", surface: "admin" },
        });
        sintese = lerSintese(cru, urlsLidas);
      } catch {
        // Síntese é ACESSÓRIA: sem ela o dono ainda recebe os passos e as leituras. Derrubar o
        // turno porque o resumo falhou seria jogar fora o trabalho que já deu certo.
        sintese = null;
      }
    }

    return NextResponse.json({
      ok: r.ok, stop: r.stop, error: r.error,
      passos: eventos, leituras: r.readings, sintese, resultados,
      recusadas: plano.recusadas, allow, agiu: agir,
      onde: remoto ? "container" : "web", orcamento: { maxPassos, maxMs },
    });
  } catch (e) {
    return NextResponse.json(
      { erro: "falha", detalhe: String((e as Error)?.message ?? e).slice(0, 300) },
      { status: 500 },
    );
  } finally {
    await driver?.close().catch(() => {});
    if (!remoto) rodandoLocal = false;
  }
}
