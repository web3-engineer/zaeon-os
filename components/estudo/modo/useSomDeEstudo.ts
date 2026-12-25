"use client";
/**
 * useSomDeEstudo — a música baixinha da vista "Estudar" (lib/audio/faixasDeEstudo: a pessoa escolhe), pelo dono único da
 * música (lib/audio/musica). Entra com o Play (o clique libera o áudio) e some com fade ao sair da vista. O botão de som
 * cala tudo, também os sonzinhos (acerto, erro, lição feita); "Sem música" tira só a música. As escolhas ficam neste
 * aparelho.
 */
import { useCallback, useEffect, useRef, useState } from "react";
import { tocarEfeito, type Efeito } from "@/lib/audio/efeitos";
import { FAIXAS, faixaDe, guardarFaixa, lerFaixa, type FaixaId } from "@/lib/audio/faixasDeEstudo";
import { musica } from "@/lib/audio/musica";

const CHAVE = "zaeon:estudo:som", CHAVE_SEM_MUSICA = "zaeon:estudo:sem-musica", VOLUME = 0.35;
const quer = (): boolean => { try { return localStorage.getItem(CHAVE) !== "0"; } catch { return true; } };
const querMusica = (): boolean => { try { return localStorage.getItem(CHAVE_SEM_MUSICA) !== "1"; } catch { return true; } };
const guardar = (chave: string, v: string) => { try { localStorage.setItem(chave, v); } catch { /* sem armazenamento */ } };

export function useSomDeEstudo() {
  /** o som está ligado (a música toca e os sonzinhos valem) */
  const [tocando, setTocando] = useState(false);
  const [faixa, setFaixa] = useState<FaixaId>(FAIXAS[0].id), [comMusica, setComMusica] = useState(true);
  useEffect(() => { setFaixa(lerFaixa()); setComMusica(querMusica()); }, []);
  const meu = useRef(false), vivo = useRef(true);
  const ligar = useCallback(() => {
    if (meu.current) return;
    meu.current = true; setTocando(true);
    if (!querMusica()) return;
    const m = musica(); m.destravar();
    void m.tocar(faixaDe(lerFaixa()).src, { loop: true, volume: VOLUME, fadeMs: 2500 }).then((ok) => {
      // saiu ou desligou enquanto a faixa chegava: não deixa tocando sozinha
      if (!meu.current || !querMusica()) { if (ok) void m.parar(300); return; }
      if (!ok) { meu.current = false; if (vivo.current) setTocando(false); }
    });
  }, []);
  /** para com fade, sem mudar a preferência (sair da vista, abrir um vídeo) */
  const calar = useCallback(() => {
    if (!meu.current) return;
    meu.current = false; if (vivo.current) setTocando(false);
    if (querMusica()) void musica().parar(900);
  }, []);
  /** o Play: só toca para quem não desligou */
  const comecar = useCallback(() => { if (quer()) ligar(); }, [ligar]);
  /** o sonzinho de um acerto, de um erro ou de uma lição feita (nada, para quem desligou o som) */
  const efeito = useCallback((e: Efeito, seguidos?: number) => { if (quer()) tocarEfeito(e, seguidos); }, []);
  const alternar = useCallback(() => {
    const liga = !meu.current;
    guardar(CHAVE, liga ? "1" : "0");
    if (liga) ligar(); else calar();
  }, [ligar, calar]);
  /** escolheu uma música: toca ela já (e liga o som, se estava desligado) */
  const escolher = useCallback((id: FaixaId) => {
    guardarFaixa(id); guardar(CHAVE_SEM_MUSICA, "0"); guardar(CHAVE, "1"); setFaixa(id); setComMusica(true);
    meu.current = false; ligar();
  }, [ligar]);
  const semMusica = useCallback(() => {
    if (meu.current && querMusica()) void musica().parar(900);
    guardar(CHAVE_SEM_MUSICA, "1"); setComMusica(false);
  }, []);
  useEffect(() => { vivo.current = true; return () => { vivo.current = false; calar(); }; }, [calar]);
  return { tocando, faixa, comMusica, comecar, calar, alternar, efeito, escolher, semMusica };
}
