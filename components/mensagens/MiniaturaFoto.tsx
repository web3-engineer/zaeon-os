"use client";
/** MiniaturaFoto — #1026 (item 3): a foto pequena ao lado do texto, na resposta e no encaminhar. */
import { useState } from "react";
import { enderecoDaFoto } from "@/lib/mensagens/fotosDaTela";

export default function MiniaturaFoto({ canalId, id }: { canalId: string; id: string }) {
  const [falhou, setFalhou] = useState(false);
  if (falhou) return null; // fica o texto "📷 Foto"
  return (
    // eslint-disable-next-line @next/next/no-img-element
    <img data-miniatura-foto="" src={enderecoDaFoto(canalId, id)} alt="" loading="lazy" draggable={false} onError={() => setFalhou(true)}
      className="h-10 w-10 shrink-0 rounded-lg bg-slate-900/10 object-cover dark:bg-white/10" />
  );
}
