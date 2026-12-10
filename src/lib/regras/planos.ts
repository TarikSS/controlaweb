// Planos da plataforma por faturamento mensal (todas as vendas registradas, pagas ou não).

export type Plano = { id: string; nome: string; limite_mensal: number | null; preco: number; ordem: number };

export type Situacao = {
  percentual: number | null; // null = plano sem limite
  nivel: "ok" | "atencao" | "excedido";
  planoIdeal: Plano; // menor plano que comporta o faturamento atual
};

/** Menor plano cujo limite comporta o faturamento. */
export function planoIdeal(faturamento: number, planos: Plano[]): Plano {
  const ordenados = [...planos].sort((a, b) => a.ordem - b.ordem);
  return ordenados.find((p) => p.limite_mensal === null || faturamento <= p.limite_mensal) ?? ordenados[ordenados.length - 1];
}

/** Situação da loja no mês: "atencao" a partir de 80% do limite, "excedido" acima de 100%. */
export function situacaoPlano(faturamento: number, plano: Plano, planos: Plano[]): Situacao {
  const ideal = planoIdeal(faturamento, planos);
  if (plano.limite_mensal === null) return { percentual: null, nivel: "ok", planoIdeal: ideal };
  const percentual = (faturamento / plano.limite_mensal) * 100;
  const nivel = percentual > 100 ? "excedido" : percentual >= 80 ? "atencao" : "ok";
  return { percentual, nivel, planoIdeal: ideal };
}

/** Início e fim do mês corrente no horário de Brasília (UTC-3), em ISO. */
export function mesAtualBrasilia(agora = new Date()): { inicio: string; fim: string; rotulo: string } {
  const br = new Date(agora.getTime() - 3 * 3600_000);
  const ano = br.getUTCFullYear();
  const mes = br.getUTCMonth();
  const inicio = new Date(Date.UTC(ano, mes, 1, 3));
  const fim = new Date(Date.UTC(ano, mes + 1, 1, 3));
  const rotulo = inicio.toLocaleDateString("pt-BR", { month: "long", year: "numeric", timeZone: "America/Sao_Paulo" });
  return { inicio: inicio.toISOString(), fim: fim.toISOString(), rotulo };
}
