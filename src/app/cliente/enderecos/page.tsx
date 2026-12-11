import { requireCliente } from "@/lib/cliente";
import type { Endereco } from "@/lib/envios";
import { CepInput } from "@/app/painel/configuracoes/integracoes/CepInput";
import { salvarEnderecos } from "../actions";

export default async function EnderecosPage({ searchParams }: PageProps<"/cliente/enderecos">) {
  const sp = await searchParams;
  const { comprador } = await requireCliente();
  const lista = (comprador.enderecos as Endereco[]) ?? [];

  return (
    <form action={salvarEnderecos} className="space-y-4">
      <h1 className="text-xl font-semibold">Meus endereços</h1>
      <p className="text-sm text-zinc-500">Até 3 endereços de entrega. Digite o CEP que o resto se completa.</p>
      {sp.salvo && <p className="rounded-lg bg-emerald-50 p-3 text-sm text-emerald-800">Endereços salvos.</p>}
      {[0, 1, 2].map((i) => {
        const e = lista[i];
        const campo = (k: keyof Endereco, rotulo: string, col = "") => (
          <div className={col}>
            <label className="rotulo">{rotulo}</label>
            <input className="campo" name={`${k}_${i}`} defaultValue={e?.[k] ?? ""} />
          </div>
        );
        return (
          <fieldset key={i} className="cartao grid gap-3 p-4 sm:grid-cols-6">
            <legend className="px-1 text-sm font-medium">Endereço {i + 1}{i > 0 && " (opcional)"}</legend>
            {campo("apelido", "Apelido (Casa, Trabalho...)", "sm:col-span-3")}
            {campo("nome", "Quem recebe", "sm:col-span-3")}
            <div className="sm:col-span-2"><label className="rotulo">CEP</label><CepCliente i={i} valor={e?.cep} /></div>
            {campo("endereco", "Rua / Avenida", "sm:col-span-3")}
            {campo("numero", "Número", "sm:col-span-1")}
            {campo("complemento", "Complemento", "sm:col-span-2")}
            {campo("bairro", "Bairro", "sm:col-span-2")}
            {campo("cidade", "Cidade", "sm:col-span-1")}
            {campo("uf", "UF", "sm:col-span-1")}
          </fieldset>
        );
      })}
      <button className="botao">Salvar endereços</button>
    </form>
  );
}

// O CepInput preenche campos chamados endereco/bairro/cidade/uf; aqui eles têm sufixo do índice
function CepCliente({ i, valor }: { i: number; valor?: string }) {
  return <CepInput defaultValue={valor} nome={`cep_${i}`} sufixo={`_${i}`} />;
}
