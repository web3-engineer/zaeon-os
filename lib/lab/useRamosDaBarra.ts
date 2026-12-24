"use client";
/**
 * #938 · Os ganchos da barra lateral do Laboratório (as regras puras moram em ./ramosDaBarra).
 *
 * useGrupoEmFoco: qual grupo da barra (Aura, Sala de Estudos, Pesquisa) está com o mouse em cima.
 *   - Entrar num grupo abre ele NA HORA e fecha o outro na hora (uma lista por vez, sem as duas abertas juntas).
 *   - Sair do grupo só fecha depois de ESPERA_FECHAR_MS: rolar a lista com a roda do mouse (o conteúdo passa por baixo
 *     do mouse parado) ou escorregar o mouse não a fecha mais. Voltar antes do tempo cancela o fechamento.
 *
 * useAlturaDoRamo: mede o espaço que sobra na barra e põe em `--ramo-max` (a altura da lista aberta).
 */
import { useCallback, useEffect, useRef, useState, type RefObject } from "react";
import { ESPERA_FECHAR_MS, tetoDoRamo, type GrupoDaBarra } from "./ramosDaBarra";

export function useGrupoEmFoco(espera = ESPERA_FECHAR_MS) {
  const [emFoco, setEmFoco] = useState<GrupoDaBarra | null>(null);
  const relogio = useRef<ReturnType<typeof setTimeout> | null>(null);
  const parar = () => { if (relogio.current) { clearTimeout(relogio.current); relogio.current = null; } };
  useEffect(() => parar, []);

  const abrir = useCallback((g: GrupoDaBarra) => { parar(); setEmFoco(g); }, []);
  const fecharDepois = useCallback((g: GrupoDaBarra) => {
    parar();
    relogio.current = setTimeout(() => { relogio.current = null; setEmFoco((a) => (a === g ? null : a)); }, espera);
  }, [espera]);
  const fecharJa = useCallback(() => { parar(); setEmFoco(null); }, []);
  return { emFoco, abrir, fecharDepois, fecharJa };
}

/** Espaço (px) entre os itens da barra (gap-3). */
const VAO = 12;

/**
 * A altura da lista aberta = o que sobra na barra (a altura dela menos tudo que NÃO é lista), com o mínimo e o teto de
 * `alturaDoRamo`; não cabe nem o mínimo → "none" (#998: um scroll só, o da barra). As listas são marcadas com `data-ramo`. Grava em `--ramo-max` no próprio container.
 * `naTela`: a barra já foi desenhada (a página mostra um "carregando" antes — aí o container ainda não existe).
 */
export function useAlturaDoRamo(container: RefObject<HTMLElement>, celular: boolean, naTela = true) {
  useEffect(() => {
    const el = container.current;
    if (!el) return;
    const medir = () => {
      const filhos = Array.from(el.children) as HTMLElement[];
      if (!filhos.length) return;
      // a altura do CONTEÚDO (do topo do 1º item ao pé do último) — o scrollHeight não serve: quando cabe, ele é a
      // altura do container, não a do conteúdo
      const conteudo = filhos[filhos.length - 1].getBoundingClientRect().bottom - filhos[0].getBoundingClientRect().top;
      const ramos = Array.from(el.querySelectorAll<HTMLElement>("[data-ramo]"));
      const dosRamos = ramos.reduce((s, r) => s + r.getBoundingClientRect().height, 0);
      const fixo = conteudo - dosRamos;
      const px = tetoDoRamo(el.clientHeight - fixo - VAO, celular);
      if (el.style.getPropertyValue("--ramo-max") !== px) el.style.setProperty("--ramo-max", px);
    };
    medir();
    const ro = typeof ResizeObserver === "undefined" ? null : new ResizeObserver(medir);
    const observarTudo = () => { if (!ro) return; ro.disconnect(); ro.observe(el); Array.from(el.children).forEach((c) => ro.observe(c)); };
    observarTudo();
    // um item que aparece DEPOIS (ex.: o botão das Mensagens, quando o resumo chega) também conta: mede de novo
    const mo = typeof MutationObserver === "undefined" ? null : new MutationObserver(() => { observarTudo(); medir(); });
    mo?.observe(el, { childList: true });
    return () => { ro?.disconnect(); mo?.disconnect(); };
  }, [container, celular, naTela]);
}
