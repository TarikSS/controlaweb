import { redirect } from "next/navigation";

// Endereço antigo: o login do lojista agora fica em /loja
export default function LoginAntigo() {
  redirect("/loja");
}
