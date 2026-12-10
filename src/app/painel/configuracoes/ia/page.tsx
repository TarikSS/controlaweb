import { redirect } from "next/navigation";

// As configurações da IA agora ficam em Integrações
export default function IAAntigo() {
  redirect("/painel/configuracoes/integracoes#claude");
}
