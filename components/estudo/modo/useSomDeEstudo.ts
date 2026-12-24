"use client";
/**
 * useSomDeEstudo — a música baixinha da vista "Estudar": a faixa calma do site, pelo dono único da música
 * (lib/audio/musica). Entra com o Play (o clique libera o áudio), some com fade ao sair da vista e tem botão; quem
 * Os sonzinhos (acerto, erro, lição feita) seguem o mesmo botão. Quem
 * desliga não ouve de novo na próxima vez (fica guardado neste aparelho).
 */
import { useCallback, useEffect, useRef, useState } from "react";
import { tocarEfeito, type Efeito } from "@/lib/audio/efeitos";
import { musica } from "@/lib/audio/musica";

export const FAIXA_DE_ESTUDO = "/assets/sounds/estudo-calmo.mp3";
const CHAVE = "zaeon:estudo:som", VOLUME = 0.35;
const quer = (): boolean => { try { return localStorage.getItem(CHAVE) !== "0"; } catch { return true; } };

export function useSomDeEstudo() {
  const [tocando, setTocando] = useState(false);
  const meu = useRef(false), vivo = useRef(true);
  const ligar = useCallback(() => {
    if (meu.current) return;
    meu.current = true; setTocando(true);
    const m = musica(); m.destravar();
    void m.tocar(FAIXA_DE_ESTUDO, { loop: true, volume: VOLUME, fadeMs: 2500 }).then((ok) => {
      // saiu ou desligou enquanto a faixa chegava: não deixa tocando sozinha
      if (!meu.current) { if (ok) void m.parar(300); return; }
      if (!ok) { meu.current = false; if (vivo.current) setTocando(false); }
    });
  }, []);
  /** para com fade, sem mudar a preferência (sair da vista, abrir um vídeo) */
  const calar = useCallback(() => {
    if (!meu.current) return;
    meu.current = false; if (vivo.current) setTocando(false);
    void musica().parar(900);
  }, []);
  /** o Play: só toca para quem não desligou */
  const comecar = useCallback(() => { if (quer()) ligar(); }, [ligar]);
  /** o sonzinho de um acerto, de um erro ou de uma lição feita (nada, para quem desligou o som) */
  const efeito = useCallback((e: Efeito, seguidos?: number) => { if (quer()) tocarEfeito(e, seguidos); }, []);
  const alternar = useCallback(() => {
    const liga = !meu.current;
    try { localStorage.setItem(CHAVE, liga ? "1" : "0"); } catch { /* sem armazenamento */ }
    if (liga) ligar(); else calar();
  }, [ligar, calar]);
  useEffect(() => { vivo.current = true; return () => { vivo.current = false; calar(); }; }, [calar]);
  return { tocando, comecar, calar, alternar, efeito };
}
