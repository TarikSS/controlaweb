import { requireCliente } from "@/lib/cliente";
import { salvarPerfil } from "../actions";

export default async function PerfilPage({ searchParams }: PageProps<"/cliente/perfil">) {
  const sp = await searchParams;
  const { comprador } = await requireCliente();
  return (
    <form action={salvarPerfil} className="cartao space-y-4 p-5">
      <h1 className="text-2xl sm:text-3xl">Meu perfil</h1>
      {sp.salvo && <p className="rounded-lg bg-folha-clara p-3 text-sm text-folha-escura">Dados salvos.</p>}
      <p className="text-sm text-apagado">WhatsApp: +{comprador.telefone.replace(/^lid:/, "")}</p>
      <div><label className="rotulo">Nome completo</label><input className="campo" name="nome" defaultValue={comprador.nome ?? ""} /></div>
      <div><label className="rotulo">E-mail (para o comprovante do Mercado Pago)</label><input className="campo" name="email" type="email" defaultValue={comprador.email ?? ""} /></div>
      <div><label className="rotulo">CPF (opcional)</label><input className="campo" name="cpf" inputMode="numeric" defaultValue={comprador.cpf ?? ""} /></div>
      <button className="botao">Salvar</button>
    </form>
  );
}
