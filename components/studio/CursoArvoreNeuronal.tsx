"use client";

/**
 * CursoArvoreNeuronal — a tela do CURSO (Sala de Estudos → card de curso) desenhada pela Árvore Neuronal.
 *
 * Liga três coisas que já existiam a um componente novo:
 *   - a árvore do curso (CursoRepo.arvore + grafo do motor) → lib/knowledge-tree/adaptadorCurso;
 *   - o MIOLO de cada lição (Aprendizado / No código / Teste) → montarConteudoLicaoHtml do CursoArvoreView,
 *     com a prática (PraticaDaLicao) ao lado quando a lição tem sandbox;
 *   - o progresso POR usuário + curso → /api/studio/forja/progresso (reserva offline no localStorage).
 *
 * Fica atrás da flag de runtime ARVORE_NEURONAL (lib/knowledge-tree/flag); desligada, a SalaCurso volta
 * pro CursoArvoreView antigo.
 */
import { useCallback, useEffect, useMemo, useRef, useState, type MouseEvent } from "react";
import { useTranslation } from "react-i18next";
import ArvoreNeuronal from "@/components/knowledge-tree/ArvoreNeuronal";
import PraticaDaLicao from "@/components/study/PraticaDaLicao";
import { CSS_CURSO_ARVORE, montarConteudoLicaoHtml } from "@/components/studio/CursoArvoreView";
import { noArvoreDoCurso } from "@/lib/knowledge-tree/adaptadorCurso";
import { carregarProgresso, salvarProgresso } from "@/lib/knowledge-tree/persistencia";
import type { NoArvore } from "@/lib/knowledge-tree/tipos";
import type { CursoRepo } from "@/lib/forja/tipos";
import type { LicaoCurada } from "@/lib/forja/licaoCurada";
import { provaQuestHtml, CSS_PROVA_QUEST } from "@/lib/quest/html";
import type { QuestaoPublica } from "@/lib/quest/prova";

const ESC = (s: string) => String(s).replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");

type Props = {
  curso: CursoRepo;
  /** o id do curso no catálogo (é a chave do progresso). */
  cursoId: string;
  licoes?: Record<string, LicaoCurada>;
  titulo?: string;
  onFechar?: () => void;
  /** P3 · curso-TRILHA: as lições vêm SEM gabarito; a prova é corrigida no servidor e libera o "concluir". */
  quest?: boolean;
};

const ROTA_PROVA = "/api/studio/forja/prova";
const pct = (a: number, t: number) => (t ? Math.round((a / t) * 100) : 0);

export default function CursoArvoreNeuronal({ curso, cursoId, licoes, titulo, onFechar, quest = false }: Props) {
  const { t } = useTranslation();
  const arvore = useMemo(() => noArvoreDoCurso(curso, licoes ?? {}, titulo), [curso, licoes, titulo]);
  const [userId, setUserId] = useState<string | null>(null);
  const [concluidas, setConcluidas] = useState<string[]>([]);

  useEffect(() => {
    let vivo = true;
    carregarProgresso(cursoId).then((r) => { if (vivo) { setUserId(r.userId); setConcluidas(r.concluidas); } });
    return () => { vivo = false; };
  }, [cursoId]);

  // P3 · trilha: os módulos aprovados NA PROVA DO SERVIDOR (o que conta) e quantos são
  const [aprovados, setAprovados] = useState<string[]>([]);
  const [totalProvas, setTotalProvas] = useState(0);
  useEffect(() => {
    if (!quest) return;
    let vivo = true;
    fetch(`${ROTA_PROVA}?cursoId=${encodeURIComponent(cursoId)}`).then((r) => (r.ok ? r.json() : null)).then((j) => {
      if (vivo && j) { setAprovados(j.aprovados ?? []); setTotalProvas(j.total ?? 0); }
    }).catch(() => undefined);
    return () => { vivo = false; };
  }, [quest, cursoId]);

  const atual = useRef<string[]>([]);
  atual.current = concluidas;
  const onConcluir = useCallback((ids: string[]) => {
    const novo = Array.from(new Set([...atual.current, ...ids]));
    atual.current = novo;
    setConcluidas(novo);
    void salvarProgresso(userId, cursoId, novo, { op: "concluir", nos: ids });
  }, [userId, cursoId]);
  const onReiniciar = useCallback(() => {
    atual.current = [];
    setConcluidas([]);
    void salvarProgresso(userId, cursoId, [], { op: "reiniciar" });
  }, [userId, cursoId]);

  // P3 · a prova da trilha: junta o que a pessoa marcou, manda pro servidor e pinta o que ele devolveu
  const enviarProva = useCallback(async (card: HTMLElement, botao: HTMLButtonElement) => {
    const noId = botao.dataset.no || "";
    const respostas: { i: number; opcao?: number; texto?: string }[] = [];
    card.querySelectorAll<HTMLElement>(".qv-q").forEach((q) => {
      const i = Number(q.dataset.q);
      const sel = q.querySelector<HTMLElement>(".qv-opt.sel");
      const txt = q.querySelector<HTMLInputElement>(".qv-txt");
      if (sel) respostas.push({ i, opcao: Number(sel.dataset.op) });
      else if (txt && txt.value.trim()) respostas.push({ i, texto: txt.value });
    });
    const saida = card.querySelector<HTMLElement>(".qv-resultado");
    botao.disabled = true;
    try {
      const r = await fetch(ROTA_PROVA, { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ cursoId, noId, respostas }) });
      const j = await r.json().catch(() => null);
      if (!r.ok) { if (saida) saida.textContent = j?.error || "Não deu pra corrigir agora. Tente de novo."; return; }
      const res = j.resultado as { acertos: number; total: number; aprovado: boolean; porQuestao: { i: number; certa: boolean; explicacao?: string }[] };
      for (const pq of res.porQuestao) {
        const q = card.querySelector<HTMLElement>(`.qv-q[data-q="${pq.i}"]`);
        if (!q) continue;
        q.classList.remove("ok", "no"); q.classList.add(pq.certa ? "ok" : "no");
        const exp = q.querySelector<HTMLElement>(".qv-exp");
        if (exp) exp.textContent = pq.explicacao ?? "";
      }
      if (saida) saida.textContent = res.aprovado ? `Aprovado: ${res.acertos}/${res.total}` : `Faltou pouco: ${res.acertos}/${res.total} — precisa de 80% (você fez ${pct(res.acertos, res.total)}%)`;
      if (Array.isArray(j.aprovados)) setAprovados(j.aprovados);
      if (res.aprovado) onConcluir([noId]);
    } catch {
      if (saida) saida.textContent = "Não deu pra corrigir agora. Tente de novo.";
    } finally {
      botao.disabled = false;
    }
  }, [cursoId, onConcluir]);

  // as questões do miolo (escolha / escrita) — por delegação, cada bloco independente
  const interagir = useCallback((e: MouseEvent<HTMLDivElement>) => {
    const alvo = e.target as HTMLElement;
    // P3 · prova da trilha (.qv-*): marcar uma opção por questão; "Enviar respostas" corrige no servidor
    const qopt = alvo.closest?.(".qv-opt") as HTMLElement | null;
    if (qopt) {
      qopt.closest(".qv-q")?.querySelectorAll(".qv-opt").forEach((x) => x.classList.remove("sel"));
      qopt.classList.add("sel");
      return;
    }
    const enviar = alvo.closest?.(".qv-enviar") as HTMLButtonElement | null;
    if (enviar) { void enviarProva(e.currentTarget, enviar); return; }
    const opt = alvo.closest?.(".av-opt") as HTMLElement | null;
    const bloco = alvo.closest?.(".av-qbloco") as HTMLElement | null;
    if (!bloco) return;
    const exp = bloco.querySelector(".av-exp") as HTMLElement | null;
    if (opt) {
      bloco.querySelectorAll(".av-opt").forEach((x) => x.classList.remove("ok", "no"));
      opt.classList.add(opt.dataset.ok ? "ok" : "no");
      if (exp) exp.innerHTML = opt.dataset.exp ? "<p>" + opt.dataset.exp + "</p>" : "";
      return;
    }
    const ver = alvo.closest?.(".av-ver") as HTMLElement | null;
    if (ver && exp) exp.innerHTML = "<p>" + ESC(t("forja.board.aceitaExemplo")) + " <code>" + (ver.dataset.resp || "") + "</code></p>";
  }, [t, enviarProva]);

  // o miolo da lição: o mesmo HTML curado do quadro antigo (Aprendizado / No código / Teste)
  const pai = useMemo(() => {
    const m = new Map<string, NoArvore>();
    const andar = (n: NoArvore) => { for (const f of n.filhos) { m.set(f.id, n); andar(f); } };
    andar(arvore);
    return m;
  }, [arvore]);
  const htmlDaLicao = useRef(new Map<string, { __html: string }>());
  const renderLicao = useCallback((no: NoArvore) => {
    const lic = licoes?.[no.id];
    const tipo = no.tipo === "raiz" ? "repo" : no.tipo === "modulo" ? "mod" : "sim";
    const mod = pai.get(no.id)?.titulo ?? curso.repo;
    // P3 · trilha: o miolo sem o quiz comum (que precisaria do gabarito) + a prova que o servidor corrige
    const html = quest
      ? montarConteudoLicaoHtml({ titulo: no.titulo, tipo, mod, resumo: no.resumo, lic: lic ? { estudo: lic.estudo, prova: [] } : undefined, tr: t })
        + provaQuestHtml(((lic?.prova ?? []) as unknown as QuestaoPublica[]), no.id)
      : montarConteudoLicaoHtml({ titulo: no.titulo, tipo, mod, resumo: no.resumo, lic, tr: t });
    // O MESMO objeto __html enquanto o HTML não muda: o React do app (o do Next) compara a prop por IDENTIDADE e
    // reescreveria o miolo a cada re-render — apagando o que a pessoa marcou e o resultado da prova (P3).
    const ant = htmlDaLicao.current.get(no.id);
    const corpo = ant && ant.__html === html ? ant : { __html: html };
    htmlDaLicao.current.set(no.id, corpo);
    return <div className="av-card av-embutido" onClick={interagir} dangerouslySetInnerHTML={corpo} />;
  }, [licoes, pai, curso.repo, t, interagir, quest]);

  // P3 · trilha: só conclui a lição que tem prova depois de passar nela
  const podeConcluir = useCallback((id: string) => !(licoes?.[id]?.prova?.length) || aprovados.includes(id), [licoes, aprovados]);
  const totalTrilha = totalProvas || Object.values(licoes ?? {}).filter((l) => l?.prova?.length).length;
  const faixaTrilha = aprovados.length >= totalTrilha && totalTrilha > 0
    ? "Trilha concluída ✓ — você pode publicar estudos sobre Solana com selo (em breve)."
    : `Provas aprovadas: ${aprovados.length}/${totalTrilha}`;
  const renderLado = useCallback((no: NoArvore) => {
    const sb = licoes?.[no.id]?.sandbox;
    return sb && (sb.inicial || "").trim() ? <PraticaDaLicao key={no.id} sandbox={sb} titulo={no.titulo} /> : null;
  }, [licoes]);

  return (
    <>
      <style dangerouslySetInnerHTML={{ __html: CSS_CURSO_ARVORE + EMBUTIDO + (quest ? CSS_PROVA_QUEST : "") }} />
      <ArvoreNeuronal
        arvore={arvore}
        concluidas={concluidas}
        onConcluir={onConcluir}
        onReiniciar={onReiniciar}
        renderLicao={renderLicao}
        renderLado={renderLado}
        titulo={(titulo || arvore.titulo || "").trim()}
        subtitulo={quest ? faixaTrilha : curso.repo}
        onFechar={onFechar}
        podeConcluir={quest ? podeConcluir : undefined}
      />
    </>
  );
}

// o miolo herda o visual do quadro antigo (.av-card h3/p/code/quiz) sem o cartão em volta
const EMBUTIDO = `.an-root{--ink:#eef2ff;--ink2:rgba(232,238,255,.92);--soft:rgba(200,212,240,.7);--panel:#1b1824;--panel-br:rgba(255,255,255,.12);--chip:rgba(255,255,255,.06);--chip-br:rgba(255,255,255,.16);--code-bg:#0b0d14;--code-ink:#cdd9ec;--code-br:rgba(255,255,255,.12);--accent:#67e8f9;--flow:linear-gradient(90deg,#f02bff,#8b5cf6 45%,#22d3ee)}
.av-embutido{background:none!important;border:0!important;box-shadow:none!important;padding:0!important;max-height:none!important;overflow:visible!important;border-radius:0!important}`;
