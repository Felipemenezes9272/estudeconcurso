import { NextResponse } from "next/server";
import { gerarJsonDeTexto } from "@/lib/gemini";
import { normalizarCartoes } from "@/lib/flashcards-ia";
import { createClient } from "@/lib/supabase/server";
import { conferirLimiteIA } from "@/lib/limite-ia";

export const runtime = "nodejs";
export const maxDuration = 150;

const ESQUEMA = {
  type: "OBJECT",
  properties: {
    cartoes: {
      type: "ARRAY",
      items: {
        type: "OBJECT",
        properties: { frente: { type: "STRING" }, verso: { type: "STRING" } },
        required: ["frente", "verso"],
      },
    },
  },
  required: ["cartoes"],
} as const;

function erro(mensagem: string, status: number) {
  return NextResponse.json({ erro: mensagem }, { status });
}

// Monta cartões de revisão a partir de um conteúdo salvo. Nada é salvo aqui: a pessoa escolhe na tela.
export async function POST(request: Request) {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) return erro("Faça login para gerar os cartões.", 401);
  const limitado = await conferirLimiteIA(supabase, user.id, "flashcards-ia");
  if (limitado) return limitado;

  let corpo: { conteudo_id?: unknown; topico_id?: unknown; foco?: unknown; quantidade?: unknown };
  try {
    corpo = await request.json();
  } catch {
    return erro("Pedido inválido.", 400);
  }
  const id = typeof corpo.conteudo_id === "string" ? corpo.conteudo_id : "";
  const topicoId = typeof corpo.topico_id === "string" ? corpo.topico_id : "";
  const foco = typeof corpo.foco === "string" ? corpo.foco.replace(/\s+/g, " ").trim().slice(0, 200) : "";
  const quantidade = Math.min(20, Math.max(3, Math.round(Number(corpo.quantidade)) || 10));
  if (!id && !topicoId) return erro("Escolha um tópico ou um conteúdo.", 400);

  let prompt: string;
  if (id) {
    const { data } = await supabase
      .from("conteudos_estudo")
      .select("titulo, texto")
      .eq("id", id)
      .is("deleted_at", null)
      .maybeSingle();
    const c = data as { titulo: string; texto: string } | null;
    if (!c) return erro("Conteúdo não encontrado.", 404);

    prompt = `Você cria flashcards de revisão para estudantes de concursos públicos brasileiros, a partir do material abaixo.

Crie ${quantidade} cartões. Regras:
- Cada cartão testa uma única ideia: frente = pergunta curta e objetiva; verso = resposta direta (no máximo 3 frases).
- Priorize o que mais cai em prova, definições, requisitos, exceções e pegadinhas.
- Use somente informações presentes no material; não invente artigos de lei, números ou súmulas.
- Não repita cartões. Escreva em português.

Material (${c.titulo}):
"""
${c.texto.slice(0, 12000)}
"""`;
  } else {
    // Direto pelo tópico do edital, sem precisar de conteúdo salvo antes.
    const { data } = await supabase
      .from("topicos")
      .select("nome, materias(nome, concursos(nome, banca))")
      .eq("id", topicoId)
      .is("deleted_at", null)
      .maybeSingle();
    const t = data as unknown as {
      nome: string;
      materias: { nome: string; concursos: { nome: string; banca: string | null } | null } | null;
    } | null;
    if (!t) return erro("Tópico não encontrado.", 404);

    // Cartões que o aluno já tem neste tópico, para a IA não repetir.
    const { data: existentes } = await supabase
      .from("flashcards")
      .select("frente")
      .eq("topico_id", topicoId)
      .is("deleted_at", null)
      .limit(40);
    const jaTem = ((existentes ?? []) as { frente: string }[]).map((x) => `- ${x.frente.slice(0, 120)}`).join("\n");

    const banca = t.materias?.concursos?.banca;
    prompt = `Você cria flashcards de revisão para estudantes de concursos públicos brasileiros.

Disciplina: ${t.materias?.nome ?? "—"}
Tópico do edital: ${t.nome}${foco ? `\nEnfoque pedido pelo aluno: ${foco}` : ""}
Concurso: ${t.materias?.concursos?.nome ?? "—"}${banca ? ` (banca ${banca})` : ""}

Crie ${quantidade} cartões sobre esse tópico. Regras:
- Cada cartão testa uma única ideia: frente = pergunta curta e objetiva; verso = resposta direta (no máximo 3 frases).
- Cubra os pontos centrais do tópico: conceitos, requisitos, classificações, exceções e as pegadinhas mais comuns em provas${banca ? ` da banca ${banca}` : ""}.
- Só afirme o que você tem certeza; NÃO invente números de artigos, leis, súmulas ou datas. Se não tiver certeza do número, descreva a regra sem citá-lo.
- Não repita cartões. Escreva em português.${jaTem ? `\n\nO aluno já tem estes cartões (não repita nem reformule):\n${jaTem}` : ""}`;
  }

  const resultado = await gerarJsonDeTexto(prompt, ESQUEMA, true);
  if (!resultado.ok) return erro(resultado.erro, resultado.status);

  const cartoes = normalizarCartoes(resultado.dados, quantidade);
  if (cartoes.length === 0) return erro("A IA não devolveu cartões aproveitáveis. Tente de novo.", 502);
  return NextResponse.json({ cartoes });
}
