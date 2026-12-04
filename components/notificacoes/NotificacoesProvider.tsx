"use client";
/**
 * NotificacoesProvider — as notificações do Perfil (#914) para o site inteiro. Montado UMA vez em app/layout.tsx:
 * consulta /api/notificacoes ao entrar, a cada 60 s e quando a aba volta ao foco (só com sessão). O pop-up
 * (PopupNotificacoes), o selo do botão Perfil, a lista pequena e a lista do Perfil leem daqui — uma consulta só.
 * Regras em lib/notificacoes/central.ts. Aceitar / Recusar usam a rota que cada tipo já tem.
 * "Cada notificação abre o pop-up uma vez": as já mostradas ficam no localStorage (por pessoa).
 */
import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import { useSession } from "next-auth/react";
import { usePathname, useRouter } from "next/navigation";
import {
  contadorDeNotificacoes, destinoDoAceite, paraPopup, pedidoDeResposta, podarMostradas, type Notificacao,
} from "@/lib/notificacoes/central";
import { abrirEstudo } from "@/lib/chat/conversasNav";

export const INTERVALO_MS = 60_000;
const CHAVE_MOSTRADAS = "zaeon.notificacoes.popup";

type Api = {
  itens: Notificacao[];
  contador: number;
  /** a primeira que ainda vai abrir o pop-up (null = nenhuma) */
  proximaDoPopup: Notificacao | null;
  /** chave da notificação sendo respondida (botões desligados) */
  ocupado: string | null;
  erro: string | null;
  limpando: boolean;
  responder: (n: Notificacao, aceitar: boolean, opcoes?: { abrir?: boolean }) => Promise<boolean>;
  /** "Ver depois": não abre mais o pop-up desta, fica só o selo */
  verDepois: (n: Notificacao) => void;
  marcarVisto: () => void;
  limpar: () => Promise<void>;
  recarregar: () => Promise<void>;
  /** o botão Perfil da barra do Laboratório se registra aqui: o pop-up aponta para ele */
  registrarAncora: (el: HTMLElement | null) => void;
  ancora: HTMLElement | null;
};

const Ctx = createContext<Api | null>(null);

/** Fora do provider (testes, páginas soltas): tudo vazio, nada quebra. */
const VAZIO: Api = {
  itens: [], contador: 0, proximaDoPopup: null, ocupado: null, erro: null, limpando: false,
  responder: async () => false, verDepois: () => {}, marcarVisto: () => {}, limpar: async () => {}, recarregar: async () => {},
  registrarAncora: () => {}, ancora: null,
};
export const useNotificacoes = (): Api => useContext(Ctx) ?? VAZIO;

function lerMostradas(chave: string): Set<string> {
  try {
    const v = JSON.parse(localStorage.getItem(chave) || "[]");
    return new Set(Array.isArray(v) ? v.filter((x): x is string => typeof x === "string") : []);
  } catch { return new Set(); }
}

export function NotificacoesProvider({ children }: { children: ReactNode }) {
  const { data: sessao, status } = useSession();
  const logado = status === "authenticated";
  const chaveLocal = `${CHAVE_MOSTRADAS}:${sessao?.user?.email ?? ""}`;
  const router = useRouter();
  const pathname = usePathname();

  const [itens, setItens] = useState<Notificacao[]>([]);
  const [vistoEm, setVistoEm] = useState<number | null>(null);
  const [mostradas, setMostradas] = useState<Set<string>>(new Set());
  const [ocupado, setOcupado] = useState<string | null>(null);
  const [erro, setErro] = useState<string | null>(null);
  const [limpando, setLimpando] = useState(false);
  const [ancora, setAncora] = useState<HTMLElement | null>(null);
  const pedido = useRef(0);

  useEffect(() => { if (logado) setMostradas(lerMostradas(chaveLocal)); }, [logado, chaveLocal]);

  const recarregar = useCallback(async () => {
    const n = ++pedido.current;
    try {
      const r = await fetch("/api/notificacoes", { cache: "no-store" });
      if (!r.ok) return;
      const j = await r.json();
      if (n !== pedido.current) return; // uma resposta velha não apaga a nova
      setItens(Array.isArray(j?.itens) ? j.itens : []);
      setVistoEm(typeof j?.sino?.vistoEm === "number" ? j.sino.vistoEm : null);
    } catch { /* sem rede: tenta de novo no próximo ciclo */ }
  }, []);

  useEffect(() => {
    if (!logado) { setItens([]); return; }
    void recarregar();
    const t = setInterval(() => { if (document.visibilityState !== "hidden") void recarregar(); }, INTERVALO_MS);
    const volta = () => { if (document.visibilityState !== "hidden") void recarregar(); };
    document.addEventListener("visibilitychange", volta);
    window.addEventListener("focus", volta);
    return () => { clearInterval(t); document.removeEventListener("visibilitychange", volta); window.removeEventListener("focus", volta); };
  }, [logado, recarregar]);

  const guardarMostrada = useCallback((chave: string) => {
    setMostradas((atual) => {
      const nova = new Set(atual).add(chave);
      // só guarda as que ainda estão na lista: o localStorage não cresce para sempre
      try { localStorage.setItem(chaveLocal, JSON.stringify(podarMostradas(nova, itens))); } catch { /* ignore */ }
      return nova;
    });
  }, [chaveLocal, itens]);

  const abrirDestino = useCallback((n: Notificacao) => {
    const d = destinoDoAceite(n);
    if (!d) return;
    if (d.tipo === "estudo") {
      abrirEstudo(d.estudoId);
      // abrirEstudo só avisa a Sala, que só existe com a aba dela aberta: no Perfil ninguém ouvia e a página ficava
      // lá (achado no teste do #914). Troca a aba do Laboratório; a Sala lê o estudo pedido ao montar.
      if (pathname !== "/research-lab") router.push("/research-lab?tab=sala-de-estudos");
      else window.dispatchEvent(new CustomEvent("zaeon:set-tab", { detail: "sala-de-estudos" }));
      return;
    }
    // já no Laboratório: recarrega para a página ler o ?tab= / ?board= (ela só lê ao montar)
    if (pathname === "/research-lab") window.location.assign(d.url);
    else router.push(d.url);
  }, [pathname, router]);

  const responder = useCallback(async (n: Notificacao, aceitar: boolean, opcoes?: { abrir?: boolean }) => {
    setOcupado(n.chave); setErro(null);
    guardarMostrada(n.chave);
    try {
      const p = pedidoDeResposta(n, aceitar);
      const r = await fetch(p.url, { method: p.method, headers: { "Content-Type": "application/json" }, body: JSON.stringify(p.body) });
      if (!r.ok && r.status !== 409) {
        const j = await r.json().catch(() => ({}));
        setErro(typeof j?.error === "string" ? j.error : "Não deu para responder agora. Tente de novo.");
        return false;
      }
      // tira da lista na hora (o servidor confirma no recarregar)
      setItens((atual) => atual.filter((i) => i.chave !== n.chave));
      void recarregar();
      if (aceitar && opcoes?.abrir && r.ok) abrirDestino(n);
      return r.ok;
    } catch {
      setErro("Sem conexão. Tente de novo.");
      return false;
    } finally { setOcupado(null); }
  }, [abrirDestino, guardarMostrada, recarregar]);

  const verDepois = useCallback((n: Notificacao) => guardarMostrada(n.chave), [guardarMostrada]);

  const marcarVisto = useCallback(() => {
    setVistoEm(Date.now());
    void fetch("/api/notificacoes", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ acao: "visto" }) }).catch(() => null);
  }, []);

  const limpar = useCallback(async () => {
    setLimpando(true);
    try {
      const r = await fetch("/api/notificacoes", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ acao: "limpar" }) });
      if (r.ok) { setVistoEm(Date.now()); await recarregar(); }
    } catch { /* ignore */ } finally { setLimpando(false); }
  }, [recarregar]);

  const api = useMemo<Api>(() => ({
    itens,
    contador: contadorDeNotificacoes(itens, vistoEm),
    proximaDoPopup: paraPopup(itens, mostradas)[0] ?? null,
    ocupado, erro, limpando, responder, verDepois, marcarVisto, limpar, recarregar,
    registrarAncora: setAncora, ancora,
  }), [itens, vistoEm, mostradas, ocupado, erro, limpando, responder, verDepois, marcarVisto, limpar, recarregar, ancora]);

  return <Ctx.Provider value={api}>{children}</Ctx.Provider>;
}
