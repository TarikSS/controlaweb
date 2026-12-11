"use client";

import { useState } from "react";

/** Campo de CEP que preenche endereço, bairro, cidade e UF pelo ViaCEP (campos com esses "name" no mesmo formulário). */
export function CepInput({ defaultValue, nome = "cep", sufixo = "" }: { defaultValue?: string; nome?: string; sufixo?: string }) {
  const [aviso, setAviso] = useState("");

  async function buscar(e: React.FocusEvent<HTMLInputElement>) {
    const cep = e.target.value.replace(/\D/g, "");
    if (cep.length !== 8) return;
    setAviso("Buscando...");
    try {
      const r = await fetch(`https://viacep.com.br/ws/${cep}/json/`).then((x) => x.json());
      if (r.erro) return setAviso("CEP não encontrado.");
      const form = e.target.form!;
      const preencher = (nomeCampo: string, valor: string) => {
        const campo = form.elements.namedItem(`${nomeCampo}${sufixo}`) as HTMLInputElement | null;
        if (campo && !campo.value) campo.value = valor;
      };
      preencher("endereco", r.logradouro);
      preencher("bairro", r.bairro);
      preencher("cidade", r.localidade);
      preencher("uf", r.uf);
      setAviso("");
    } catch {
      setAviso("Não consegui buscar o CEP; preencha manualmente.");
    }
  }

  return (
    <div>
      <input className="campo" name={nome} inputMode="numeric" defaultValue={defaultValue} onBlur={buscar} placeholder="00000-000" />
      {aviso && <p className="mt-1 text-xs text-zinc-500">{aviso}</p>}
    </div>
  );
}
