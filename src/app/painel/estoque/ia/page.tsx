import Link from "next/link";
import { requireLojista } from "@/lib/auth";
import { CadastroPorFoto } from "./CadastroPorFoto";
import { Dica } from "@/components/Dica";

export default async function CadastroIAPage() {
  const { supabase, loja } = await requireLojista();
  const { data: categorias } = await supabase.from("categorias").select("id, nome").eq("loja_id", loja.id).order("ordem").order("nome");

  return (
    <div className="max-w-4xl space-y-5">
      <div>
        <h1 className="text-2xl font-semibold">Cadastro por foto</h1>
        <p className="text-sm text-zinc-500">
          Tire ou escolha as fotos: a IA sugere nome, descrição e categoria. Você confere, informa o valor e salva.
          Ajuste o estilo das descrições em <Link href="/painel/configuracoes/integracoes#claude" className="text-emerald-700 underline">Integrações</Link>.
        </p>
      </div>
      <Dica titulo="Dicas para a IA acertar mais">
        <ul>
          <li>Uma foto por produto, com a embalagem inteira e o nome visível. Luz boa e sem reflexo ajudam muito.</li>
          <li>Pode escolher várias fotos de uma vez; a IA analisa três por vez.</li>
          <li>Confira sempre o nome e a descrição. Quando a confiança vier &quot;média&quot; ou &quot;baixa&quot;, leia o aviso ao lado.</li>
          <li>Preencha o valor e clique em <b>Salvar</b> em cada um, ou use <b>Salvar todos com valor preenchido</b>.</li>
          <li>Fotos extras (verso, detalhes) você adiciona depois, editando o produto no estoque.</li>
        </ul>
      </Dica>
      <CadastroPorFoto lojaId={loja.id} categorias={categorias ?? []} />
    </div>
  );
}
