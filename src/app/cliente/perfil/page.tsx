import { requireCliente } from "@/lib/cliente";
import { salvarPerfil } from "../actions";

export default async function PerfilPage({ searchParams }: PageProps<"/cliente/perfil">) {
  const sp = await searchParams;
  const { comprador } = await requireCliente();
  return (
    <form action={salvarPerfil} className="cartao space-y-4 p-5">
      <h1 className="text-xl font-semibold">Meu perfil</h1>
      {sp.salvo && <p className="rounded-lg bg-emerald-50 p-3 text-sm text-emerald-800">Dados salvos.</p>}
      <p className="text-sm text-zinc-500">WhatsApp: +{comprador.telefone.replace(/^lid:/, "")}</p>
      <div><label className="rotulo">Nome completo</label><input className="campo" name="nome" defaultValue={comprador.nome ?? ""} /></div>
      <div><label className="rotulo">E-mail (para o comprovante do Mercado Pago)</label><input className="campo" name="email" type="email" defaultValue={comprador.email ?? ""} /></div>
      <div><label className="rotulo">CPF (opcional)</label><input className="campo" name="cpf" inputMode="numeric" defaultValue={comprador.cpf ?? ""} /></div>
      <button className="botao">Salvar</button>
    </form>
  );
}
