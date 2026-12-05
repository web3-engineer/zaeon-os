"use client";
/**
 * NotificacoesProvider — as notificações do Perfil (#914) para o site inteiro. Montado UMA vez em app/layout.tsx:
 * consulta /api/notificacoes ao entrar, a cada 60 s e quando a aba volta ao foco (só com sessão). O pop-up
 * (PopupNotificacoes), o selo do botão Perfil, a lista pequena e a lista do Perfil leem daqui — uma consulta só.
 * Regras em lib/notificacoes/central.ts. Aceitar / Recusar usam a rota que cada tipo já tem.
 * "Cada notificação abre o pop-up uma vez": as já mostradas ficam no localStorage (por pessoa) e, desde o #917,
 * também na conta (/api/onboard/vistos, campo User.toursVistos) — quem viu no computador não vê de novo no celular.
 * O pop-up só oferece a fila depois de ler a conta (ou de CONTA_MS sem resposta), para não abrir o que já foi visto.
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
const ROTA_VISTOS = "/api/onboard/vistos";
/** quanto o pop-up espera a conta responder antes de decidir só pelo navegador */
export const CONTA_MS = 2500;

type Api = {
  itens: Notificacao[];
  contador: number;
  /** a primeira que ainda vai abrir o pop-up (null = nenhuma) */
  proximaDoPopup: Notificacao | null;
  /** #917: todas as que ainda vão abrir o pop-up (com 2 ou mais, o pop-up mostra a lista) */
  filaDoPopup: Notificacao[];
  /** chave da notificação sendo respondida (botões desligados) */
  ocupado: string | null;
  erro: string | null;
  limpando: boolean;
  responder: (n: Notificacao, aceitar: boolean, opcoes?: { abrir?: boolean }) => Promise<boolean>;
  /** "Ver depois": não abre mais o pop-up desta(s), fica só o selo */
  verDepois: (n: Notificacao | readonly Notificacao[]) => void;
  /** #917: "Aceitar todos" — uma de cada vez, sem abrir nada; devolve quantas deram certo */
  aceitarTodas: (ns: readonly Notificacao[]) => Promise<number>;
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
  itens: [], contador: 0, proximaDoPopup: null, filaDoPopup: [], ocupado: null, erro: null, limpando: false,
  responder: async () => false, verDepois: () => {}, aceitarTodas: async () => 0, marcarVisto: () => {}, limpar: async () => {}, recarregar: async () => {},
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
  const [contaLida, setContaLida] = useState(false);
  const pedido = useRef(0);
  const mostradasRef = useRef(mostradas);
  mostradasRef.current = mostradas;

  // o navegador na hora; a conta (outro aparelho pode já ter mostrado) assim que responder
  useEffect(() => {
    if (!logado) { setContaLida(false); return; }
    setMostradas(lerMostradas(chaveLocal));
    let vivo = true;
    const desistir = setTimeout(() => { if (vivo) setContaLida(true); }, CONTA_MS);
    void (async () => {
      try {
        const r = await fetch(ROTA_VISTOS, { cache: "no-store" });
        const j = r.ok ? await r.json().catch(() => null) : null;
        const daConta = Array.isArray(j?.popups) ? (j.popups as unknown[]).filter((x): x is string => typeof x === "string") : [];
        if (vivo && daConta.length) setMostradas((atual) => new Set([...atual, ...daConta]));
      } catch { /* sem rede: decide pelo navegador */ } finally { if (vivo) { clearTimeout(desistir); setContaLida(true); } }
    })();
    return () => { vivo = false; clearTimeout(desistir); };
  }, [logado, chaveLocal]);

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

  const guardarMostradas = useCallback((chaves: readonly string[]) => {
    if (!chaves.length) return;
    const nova = new Set(mostradasRef.current);
    for (const k of chaves) nova.add(k);
    mostradasRef.current = nova;
    setMostradas(nova);
    // só guarda as que ainda estão na lista: o localStorage e a conta não crescem para sempre
    const vivas = podarMostradas(nova, itens);
    try { localStorage.setItem(chaveLocal, JSON.stringify(vivas)); } catch { /* ignore */ }
    void fetch(ROTA_VISTOS, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ popups: vivas }) }).catch(() => null);
  }, [chaveLocal, itens]);
  const guardarMostrada = useCallback((chave: string) => guardarMostradas([chave]), [guardarMostradas]);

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
    try {
      const p = pedidoDeResposta(n, aceitar);
      const r = await fetch(p.url, { method: p.method, headers: { "Content-Type": "application/json" }, body: JSON.stringify(p.body) });
      if (!r.ok && r.status !== 409) {
        // não marca como mostrada: o convite fica no pop-up, com o erro (senão sumia calado)
        const j = await r.json().catch(() => ({}));
        setErro(typeof j?.error === "string" ? j.error : "Não deu para responder agora. Tente de novo.");
        return false;
      }
      guardarMostrada(n.chave);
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

  const verDepois = useCallback((n: Notificacao | readonly Notificacao[]) => {
    const lista: readonly Notificacao[] = Array.isArray(n) ? n : [n as Notificacao];
    guardarMostradas(lista.map((x) => x.chave));
  }, [guardarMostradas]);

  const aceitarTodas = useCallback(async (ns: readonly Notificacao[]) => {
    let certas = 0;
    // uma de cada vez: cada rota é de um tipo, e o erro de uma não esconde as outras
    for (const n of ns) if (await responder(n, true)) certas++;
    return certas;
  }, [responder]);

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

  const api = useMemo<Api>(() => {
    const fila = contaLida ? paraPopup(itens, mostradas) : [];
    return {
      itens,
      contador: contadorDeNotificacoes(itens, vistoEm),
      proximaDoPopup: fila[0] ?? null,
      filaDoPopup: fila,
      ocupado, erro, limpando, responder, verDepois, aceitarTodas, marcarVisto, limpar, recarregar,
      registrarAncora: setAncora, ancora,
    };
  }, [itens, vistoEm, mostradas, contaLida, ocupado, erro, limpando, responder, verDepois, aceitarTodas, marcarVisto, limpar, recarregar, ancora]);

  return <Ctx.Provider value={api}>{children}</Ctx.Provider>;
}
