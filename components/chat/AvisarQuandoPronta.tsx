"use client";
/**
 * AvisarQuandoPronta — quando um turno do chat acaba com a aba escondida, marca o título da aba até a pessoa voltar e,
 * se ela ligou aqui e o navegador deixou, mostra um aviso do sistema (lib/chat/avisoDePronto). A permissão do navegador
 * só é pedida no clique da pessoa nesta caixa, nunca ao abrir a página. Fica dentro dos Ajustes do chat.
 */
import { useCallback, useEffect, useRef, useState } from "react";
import { EVT_TURNO_FIM } from "@/lib/onboarding/tourSala";
import { CORPO_DO_AVISO, TITULO_DO_AVISO, aoFicarPronta, avisoLigado, estadoEmFrase, gravarAvisoLigado, tituloComMarca, tituloSemMarca, type Permissao } from "@/lib/chat/avisoDePronto";

const permissaoAgora = (): Permissao => { try { return typeof Notification === "undefined" ? "sem-suporte" : Notification.permission; } catch { return "sem-suporte"; } };

export function AvisarQuandoPronta() {
  const [ligado, setLigado] = useState(false), [permissao, setPermissao] = useState<Permissao>("default");
  const ligadoRef = useRef(false); ligadoRef.current = ligado;
  useEffect(() => { try { setLigado(avisoLigado(localStorage)); } catch { /* sem armazenamento */ } setPermissao(permissaoAgora()); }, []);

  useEffect(() => {
    const pronta = () => {
      const oQue = aoFicarPronta({ escondida: document.visibilityState === "hidden", ligado: ligadoRef.current, permissao: permissaoAgora() });
      if (oQue.marca) document.title = tituloComMarca(document.title);
      if (oQue.aviso) try { const n = new Notification(TITULO_DO_AVISO, { body: CORPO_DO_AVISO, tag: "zaeon-resposta-pronta" }); n.onclick = () => { try { window.focus(); } catch { /* sem foco */ } n.close(); }; } catch { /* o navegador recusou: fica a marca no título */ }
    };
    const voltou = () => { if (document.visibilityState !== "hidden") document.title = tituloSemMarca(document.title); };
    window.addEventListener(EVT_TURNO_FIM, pronta); document.addEventListener("visibilitychange", voltou); window.addEventListener("focus", voltou);
    return () => { window.removeEventListener(EVT_TURNO_FIM, pronta); document.removeEventListener("visibilitychange", voltou); window.removeEventListener("focus", voltou); document.title = tituloSemMarca(document.title); };
  }, []);

  const mudar = useCallback(async (quer: boolean) => {
    let p = permissaoAgora();
    if (quer && p === "default") try { p = await Notification.requestPermission(); } catch { p = permissaoAgora(); }
    setPermissao(p);
    const fica = quer && p === "granted";
    setLigado(fica); try { gravarAvisoLigado(localStorage, fica); } catch { /* sem armazenamento: vale só nesta visita */ }
  }, []);

  const frase = estadoEmFrase(ligado, permissao);
  return (
    <>
      <label className="flex items-center gap-1.5" title="Com a página em outra aba, um aviso do sistema quando a resposta terminar. O aviso não mostra o texto da conversa.">
        <input type="checkbox" data-avisar-pronta checked={ligado} disabled={permissao === "sem-suporte" || permissao === "denied"} onChange={(e) => void mudar(e.target.checked)} />Avisar quando a resposta ficar pronta
      </label>
      {frase ? <p data-avisar-pronta-estado role="status" className="basis-full">{frase}</p> : null}
    </>
  );
}
