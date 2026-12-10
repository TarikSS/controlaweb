"use client";

import { useState } from "react";
import { enviarFoto } from "@/lib/fotos";

/** Campo de fotos: envia direto ao Storage e grava as URLs em inputs escondidos "fotos" para o formulário. */
export function FotosInput({ lojaId, iniciais }: { lojaId: string; iniciais: string[] }) {
  const [fotos, setFotos] = useState<string[]>(iniciais);
  const [enviando, setEnviando] = useState(0);
  const [erro, setErro] = useState("");

  async function adicionar(arquivos: FileList | null) {
    if (!arquivos?.length) return;
    setErro("");
    setEnviando((n) => n + arquivos.length);
    await Promise.all(
      Array.from(arquivos).map(async (arquivo) => {
        try {
          const url = await enviarFoto(arquivo, lojaId, "fotos");
          setFotos((atual) => [...atual, url]);
        } catch (e) {
          setErro((e as Error).message);
        } finally {
          setEnviando((n) => n - 1);
        }
      }),
    );
  }

  const mover = (i: number, d: number) =>
    setFotos((f) => {
      const n = [...f];
      const j = i + d;
      if (j < 0 || j >= n.length) return f;
      [n[i], n[j]] = [n[j], n[i]];
      return n;
    });

  return (
    <div>
      {fotos.map((url) => <input key={url} type="hidden" name="fotos" value={url} />)}
      <div className="mb-3 flex flex-wrap gap-3">
        {fotos.map((url, i) => (
          <div key={url} className="relative">
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img src={url} alt="" className="h-24 w-24 rounded-lg border object-cover" />
            {i === 0 && <span className="absolute left-1 top-1 rounded bg-emerald-600 px-1 text-[10px] text-white">capa</span>}
            <div className="mt-1 flex justify-center gap-2 text-xs">
              <button type="button" onClick={() => mover(i, -1)} className="text-zinc-500 hover:text-zinc-900">◀</button>
              <button type="button" onClick={() => setFotos((f) => f.filter((x) => x !== url))} className="text-red-600">remover</button>
              <button type="button" onClick={() => mover(i, 1)} className="text-zinc-500 hover:text-zinc-900">▶</button>
            </div>
          </div>
        ))}
        {enviando > 0 && <div className="flex h-24 w-24 items-center justify-center rounded-lg border border-dashed text-xs text-zinc-500">Enviando {enviando}...</div>}
      </div>
      <input className="campo" type="file" accept="image/*" multiple onChange={(e) => { adicionar(e.target.files); e.target.value = ""; }} />
      {erro && <p className="mt-1 text-sm text-red-600">{erro}</p>}
      <p className="mt-1 text-xs text-zinc-400">A primeira foto é a capa, enviada no WhatsApp. Fotos grandes são reduzidas automaticamente.</p>
    </div>
  );
}
