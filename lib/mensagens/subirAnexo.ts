/**
 * lib/mensagens/subirAnexo.ts — #991 PR 2 (item 13): sobe um PDF (#998 PR 2: ou uma foto) para a conversa mostrando o andamento (CLIENTE).
 * XHR (o fetch não diz quanto já subiu): a bandeja mostra a barrinha e o "Subindo… 62%"; o ✕ cancela a subida.
 */
import type { AnexoWire } from "@/lib/canal/wire";

export type Subida = { promessa: Promise<AnexoWire>; cancelar: () => void };

export function subirAnexo(canalId: string, arquivo: File, aoAndar: (porcento: number) => void, medidas?: { largura: number; altura: number; mini?: string }): Subida {
  const xhr = new XMLHttpRequest();
  const promessa = new Promise<AnexoWire>((ok, falhou) => {
    xhr.open("POST", `/api/canal/${canalId}/anexo`);
    xhr.upload.onprogress = (e) => { if (e.lengthComputable) aoAndar(Math.min(99, Math.round((e.loaded / e.total) * 100))); };
    xhr.onload = () => {
      let j: { anexo?: AnexoWire; error?: string } = {};
      try { j = JSON.parse(xhr.responseText || "{}"); } catch { /* resposta sem JSON */ }
      if (xhr.status >= 200 && xhr.status < 300 && j.anexo) { aoAndar(100); ok(j.anexo); }
      else falhou(new Error(j.error || (xhr.status === 401 ? "Entre na sua conta para anexar arquivos." : "Não subiu")));
    };
    xhr.onerror = () => falhou(new Error("Sem conexão"));
    xhr.onabort = () => falhou(new Error("cancelado"));
    const corpo = new FormData();
    if (medidas) { corpo.append("largura", String(medidas.largura)); corpo.append("altura", String(medidas.altura)); if (medidas.mini) corpo.append("mini", medidas.mini); }
    corpo.append("arquivo", arquivo, arquivo.name);
    xhr.send(corpo);
  });
  return { promessa, cancelar: () => xhr.abort() };
}
