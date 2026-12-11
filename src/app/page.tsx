import { Porta } from "@/components/Porta";

export default function Inicio() {
  return (
    <Porta>
      <h1 className="text-[34px] leading-[1.05]">Vendas pelo WhatsApp, sob controle.</h1>
      <ul className="mt-10 border-y">
        <Porta.Item href="/entrar" titulo="Sou cliente" texto="Pagar pedidos, ver o cofre e acompanhar envios" />
        <Porta.Item href="/loja" titulo="Sou lojista" texto="Estoque, leilões, cobrança e envios" />
      </ul>
    </Porta>
  );
}
