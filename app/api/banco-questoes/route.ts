import { NextResponse } from "next/server";
import { extrairJsonDoPdf, lerPdf } from "@/lib/gemini";
import { ESQUEMA_EXTRACAO, MAX_EXTRAIDAS, normalizarExtraidas, promptExtracao } from "@/lib/banco-questoes";
import { createClient } from "@/lib/supabase/server";
import { conferirLimiteIA } from "@/lib/limite-ia";

export const runtime = "nodejs";
export const maxDuration = 300;

function erro(mensagem: string, status: number) {
  return NextResponse.json({ erro: mensagem, status }, { status });
}

// Lê um PDF com questões e devolve as questões encontradas para o aluno conferir. Nada é salvo aqui.
export async function POST(request: Request) {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) return erro("Faça login para importar questões.", 401);
  const limitado = await conferirLimiteIA(supabase, user.id, "banco-questoes");
  if (limitado) return limitado;

  let form: FormData;
  try {
    form = await request.formData();
  } catch {
    return erro("Não consegui ler o arquivo enviado. Tente novamente.", 400);
  }

  const pdf = await lerPdf(form);
  if (!pdf.ok) return erro(pdf.erro, pdf.status);

  const resultado = await extrairJsonDoPdf(pdf.bytes, promptExtracao(), ESQUEMA_EXTRACAO);
  if (!resultado.ok) return erro(resultado.erro, resultado.status);

  const { fonte, questoes } = normalizarExtraidas(resultado.dados);
  if (questoes.length === 0) {
    return erro(
      "Não encontrei questões aproveitáveis nesse PDF. Confira se ele tem texto (PDF escaneado como imagem pode falhar) e tente indicar as páginas das questões.",
      422,
    );
  }
  return NextResponse.json({ fonte, questoes, limite: MAX_EXTRAIDAS });
}
