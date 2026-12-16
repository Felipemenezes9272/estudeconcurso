import type { SupabaseClient } from "@supabase/supabase-js";
import { NextResponse } from "next/server";

// Quantas chamadas de IA cada pessoa pode fazer por janela. Protege a cota gratuita do Gemini.
export const LIMITE_POR_JANELA = 40;
export const JANELA_MINUTOS = 60;

export type DecisaoLimite = { permitido: boolean; restantes: number };

/** Decide com base em quantas chamadas já foram feitas na janela. Função pura. */
export function decidirLimite(usadas: number, limite = LIMITE_POR_JANELA): DecisaoLimite {
  const restantes = Math.max(0, limite - usadas);
  return { permitido: usadas < limite, restantes };
}

/**
 * Conta as chamadas da última hora e registra a atual. Devolve uma resposta 429 se passou do limite,
 * ou null se pode seguir. Se a tabela ainda não existe (SQL da fase 19 não rodado), não bloqueia ninguém.
 */
export async function conferirLimiteIA(
  supabase: SupabaseClient,
  userId: string,
  rota: string,
): Promise<NextResponse | null> {
  try {
    const desde = new Date(Date.now() - JANELA_MINUTOS * 60_000).toISOString();
    const { count, error } = await supabase
      .from("uso_ia")
      .select("id", { count: "exact", head: true })
      .eq("user_id", userId)
      .gte("created_at", desde);
    if (error) return null;

    const { permitido } = decidirLimite(count ?? 0);
    if (!permitido) {
      return NextResponse.json(
        {
          erro: `Você usou a IA ${LIMITE_POR_JANELA} vezes na última hora. Espere um pouco e tente de novo (isso protege a cota gratuita).`,
        },
        { status: 429 },
      );
    }

    await supabase.from("uso_ia").insert({ user_id: userId, rota });
    // Limpeza oportunista: registros com mais de 2 dias não servem para nada.
    if (Math.random() < 0.05) {
      await supabase
        .from("uso_ia")
        .delete()
        .eq("user_id", userId)
        .lt("created_at", new Date(Date.now() - 2 * 86_400_000).toISOString());
    }
    return null;
  } catch {
    return null;
  }
}
