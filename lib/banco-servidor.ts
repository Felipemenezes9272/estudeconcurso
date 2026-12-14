// Guarda no banco de questões as questões geradas pela IA. Só roda no servidor.
// É um passo "de brinde": se falhar (ex.: tabela ainda não criada), o fluxo principal segue normalmente.

import type { SupabaseClient } from "@supabase/supabase-js";
import { chaveDaQuestao } from "@/lib/banco-questoes";

export type QuestaoParaBanco = {
  enunciado: string;
  alternativas: string[];
  correta: number;
  explicacao?: string | null;
};

/** Salva as questões (sem repetir as que já existem). Devolve quantas entraram; 0 se algo falhar. */
export async function guardarQuestoesNoBanco(
  supabase: SupabaseClient,
  questoes: QuestaoParaBanco[],
  opcoes: { tipo: "multipla" | "certo_errado"; fonte: string; topicoId?: string | null },
): Promise<number> {
  try {
    if (questoes.length === 0) return 0;
    const { data, error } = await supabase.from("banco_questoes").select("chave").is("deleted_at", null).limit(20000);
    if (error) return 0;
    const jaTem = new Set(((data ?? []) as { chave: string }[]).map((e) => e.chave));

    const novas: QuestaoParaBanco[] = [];
    for (const q of questoes) {
      const chave = chaveDaQuestao(q.enunciado);
      if (!chave || jaTem.has(chave)) continue;
      jaTem.add(chave);
      novas.push(q);
    }
    if (novas.length === 0) return 0;

    const { error: erroInsert } = await supabase.from("banco_questoes").insert(
      novas.map((q) => ({
        topico_id: opcoes.topicoId || null,
        fonte: opcoes.fonte.slice(0, 150),
        tipo: opcoes.tipo,
        enunciado: q.enunciado,
        alternativas: q.alternativas,
        correta: q.correta,
        gabarito_pdf: false,
        origem: "ia",
        explicacao: q.explicacao || null,
        chave: chaveDaQuestao(q.enunciado),
      })),
    );
    return erroInsert ? 0 : novas.length;
  } catch {
    return 0;
  }
}
