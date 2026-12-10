import "server-only";
import Anthropic from "@anthropic-ai/sdk";

export type Sugestao = {
  nome: string;
  descricao: string;
  categoria: string; // nome de uma categoria existente da loja, ou "" se nenhuma servir
  atributos: { chave: string; valor: string }[];
  confianca: "alta" | "media" | "baixa";
  observacao: string; // avisos ao lojista: foto desfocada, item não identificado com certeza etc.
};

const esquema = {
  type: "object",
  properties: {
    nome: { type: "string", description: "Nome curto e específico do produto, como um colecionador buscaria" },
    descricao: { type: "string", description: "Texto da legenda da foto no WhatsApp" },
    categoria: { type: "string", description: "Exatamente um dos nomes de categoria fornecidos, ou string vazia" },
    atributos: {
      type: "array",
      items: {
        type: "object",
        properties: { chave: { type: "string" }, valor: { type: "string" } },
        required: ["chave", "valor"],
        additionalProperties: false,
      },
    },
    confianca: { type: "string", enum: ["alta", "media", "baixa"] },
    observacao: { type: "string" },
  },
  required: ["nome", "descricao", "categoria", "atributos", "confianca", "observacao"],
  additionalProperties: false,
} as const;

const INSTRUCOES_PADRAO = `- Descrição em 2 a 4 linhas, direta, sem exageros de marketing.
- Destaque o que um colecionador quer saber: marca, linha/série, ano, escala, edição especial, estado da embalagem.
- Não invente informação que não dá para ver na foto. Na dúvida, deixe de fora e explique em "observacao".
- Sem preço no texto (o preço vai na enquete).`;

/** Analisa a foto de um produto e sugere nome, descrição, categoria e atributos. */
export async function descreverProduto(params: {
  urlFoto: string;
  categorias: string[];
  instrucoesLoja?: string | null;
  /** chave da loja (Integrações); sem ela, usa a da plataforma como reserva */
  apiKeyLoja?: string | null;
  modeloLoja?: string | null;
}): Promise<Sugestao> {
  const apiKey = params.apiKeyLoja || process.env.ANTHROPIC_API_KEY;
  if (!apiKey) throw new Error("Configure a chave do Claude em Configurações → Integrações (APIs).");

  const client = new Anthropic({ apiKey });
  const modelo = params.modeloLoja || process.env.ANTHROPIC_MODEL || "claude-sonnet-5-5";

  const prompt = `Você ajuda uma loja que vende produtos em grupos de WhatsApp (leilões e venda direta por enquete).
Analise a foto e prepare o cadastro do produto, em português do Brasil.

Categorias da loja: ${params.categorias.length ? params.categorias.map((c) => `"${c}"`).join(", ") : "(nenhuma cadastrada)"}
Escolha a categoria só entre essas; se nenhuma servir, deixe vazio.

Atributos: liste o que for visível e útil para busca (ex.: marca, linha, ano, escala, cor, estado, número na coleção).

Como escrever:
${params.instrucoesLoja?.trim() || INSTRUCOES_PADRAO}

Em "confianca": "alta" se identificou o produto com segurança, "media" se há dúvida em detalhes, "baixa" se não deu para identificar.`;

  const resposta = await client.messages.create({
    model: modelo,
    max_tokens: 1500,
    messages: [
      {
        role: "user",
        content: [
          { type: "image", source: { type: "url", url: params.urlFoto } },
          { type: "text", text: prompt },
        ],
      },
    ],
    output_config: { format: { type: "json_schema", schema: esquema } },
  });

  if (resposta.stop_reason === "refusal") throw new Error("A IA não analisou esta foto.");
  const bloco = resposta.content.find((b) => b.type === "text");
  if (!bloco || bloco.type !== "text") throw new Error("A IA não devolveu resposta.");
  return JSON.parse(bloco.text) as Sugestao;
}
