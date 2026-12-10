// Apuração dos vencedores de uma enquete no encerramento do PDV.
//
// Regras:
// - Vale a escolha FINAL de cada votante (a pessoa pode trocar ou retirar o voto).
// - Ignora: votos no "X", telefones banidos, eventos depois do encerramento.
// - Leilão: sempre 1 unidade. Vence a opção de maior valor; empate = quem marcou essa opção primeiro.
// - Venda direta: N unidades (quantidade ofertada). Levam os N primeiros a marcar o valor.

export type EventoVoto = {
  telefone: string;
  nome?: string | null;
  /** índice da opção escolhida; null = voto retirado */
  opcaoIndex: number | null;
  votadoEm: Date;
};

export type Vencedor = {
  telefone: string;
  nome?: string | null;
  opcaoIndex: number;
  valor: number;
  votadoEm: Date;
};

export type EntradaApuracao = {
  tipo: "leilao" | "venda_direta";
  /** valores numéricos das opções, na mesma ordem da enquete. Na venda direta, o "X" tem valor null. */
  valores: (number | null)[];
  qtdOfertada: number;
  eventos: EventoVoto[];
  encerramento: Date;
  banidos?: Set<string>;
};

/** Escolha final de cada votante, com a hora em que marcou essa escolha. */
export function escolhasFinais(eventos: EventoVoto[], encerramento: Date): Map<string, EventoVoto> {
  const validos = eventos
    .filter((e) => e.votadoEm.getTime() <= encerramento.getTime())
    .sort((a, b) => a.votadoEm.getTime() - b.votadoEm.getTime());

  const finais = new Map<string, EventoVoto>();
  for (const e of validos) {
    if (e.opcaoIndex === null) finais.delete(e.telefone);
    else finais.set(e.telefone, e);
  }
  return finais;
}

export function apurar(entrada: EntradaApuracao): Vencedor[] {
  const { tipo, valores, eventos, encerramento } = entrada;
  const banidos = entrada.banidos ?? new Set<string>();
  const qtd = tipo === "leilao" ? 1 : Math.max(1, entrada.qtdOfertada);

  const candidatos: Vencedor[] = [];
  for (const e of escolhasFinais(eventos, encerramento).values()) {
    if (banidos.has(e.telefone)) continue;
    const valor = valores[e.opcaoIndex!];
    if (valor === null || valor === undefined) continue; // "X" ou índice inválido
    candidatos.push({ telefone: e.telefone, nome: e.nome, opcaoIndex: e.opcaoIndex!, valor, votadoEm: e.votadoEm });
  }

  candidatos.sort((a, b) => {
    if (tipo === "leilao" && b.valor !== a.valor) return b.valor - a.valor;
    return a.votadoEm.getTime() - b.votadoEm.getTime();
  });

  return candidatos.slice(0, qtd);
}

/** Linha da tabela "votos" (cada troca de voto é uma linha). */
export type LinhaVoto = { telefone: string; nome_whatsapp?: string | null; opcao_index: number | null; votado_em: string };

/** Converte o histórico de votos do banco nos eventos que a apuração usa. */
export function eventosDoBanco(linhas: LinhaVoto[]): EventoVoto[] {
  return linhas.map((l) => ({ telefone: l.telefone, nome: l.nome_whatsapp ?? null, opcaoIndex: l.opcao_index, votadoEm: new Date(l.votado_em) }));
}
