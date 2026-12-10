"use client";

import { createClient } from "@/lib/supabase/client";

/**
 * Reduz a foto no navegador (lado maior até 1600 px, JPEG 85%).
 * Foto de celular cai de ~4 MB para ~300 KB: envia rápido, ocupa menos espaço e gasta menos na IA.
 */
export async function reduzirImagem(arquivo: File, ladoMaximo = 1600): Promise<Blob> {
  const bitmap = await createImageBitmap(arquivo, { imageOrientation: "from-image" });
  const escala = Math.min(1, ladoMaximo / Math.max(bitmap.width, bitmap.height));
  const largura = Math.round(bitmap.width * escala);
  const altura = Math.round(bitmap.height * escala);

  const canvas = document.createElement("canvas");
  canvas.width = largura;
  canvas.height = altura;
  canvas.getContext("2d")!.drawImage(bitmap, 0, 0, largura, altura);
  bitmap.close();

  return new Promise((resolve, reject) =>
    canvas.toBlob((b) => (b ? resolve(b) : reject(new Error("Não consegui processar a foto"))), "image/jpeg", 0.85),
  );
}

/**
 * Reduz e envia a foto direto do navegador para o Storage, na pasta da loja.
 * Não passa pelo servidor da Vercel (que recusa envios acima de 4,5 MB).
 */
export async function enviarFoto(arquivo: File, lojaId: string, pasta: string): Promise<string> {
  const supabase = createClient();
  const blob = await reduzirImagem(arquivo);
  const caminho = `${lojaId}/${pasta}/${crypto.randomUUID()}.jpg`;
  const { error } = await supabase.storage.from("produtos").upload(caminho, blob, { contentType: "image/jpeg" });
  if (error) throw new Error(`Falha ao enviar foto: ${error.message}`);
  return supabase.storage.from("produtos").getPublicUrl(caminho).data.publicUrl;
}
