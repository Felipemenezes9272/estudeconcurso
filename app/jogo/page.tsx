import Arena from "@/components/Arena";
import { formatarData } from "@/lib/datas";
import { nivelDoJogador, type CartaoJogo } from "@/lib/jogo";
import { createClient } from "@/lib/supabase/server";

export const metadata = { title: "Arena de Cartões · Estudos para Concursos" };

type LinhaCartao = {
  id: string;
  topico_id: string;
  frente: string;
  verso: string;
  topicos: { nome: string } | null;
};
type Partida = { id: string; pontos: number; acertos: number; total: number; melhor_combo: number; created_at: string };

export default async function JogoPage() {
  const supabase = await createClient();
  const [cartoesRes, partidasRes] = await Promise.all([
    supabase
      .from("flashcards")
      .select("id, topico_id, frente, verso, topicos(nome)")
      .is("deleted_at", null)
      .limit(500),
    supabase
      .from("jogo_partidas")
      .select("id, pontos, acertos, total, melhor_combo, created_at")
      .order("created_at", { ascending: false })
      .limit(200),
  ]);

  const cartoes: CartaoJogo[] = ((cartoesRes.data ?? []) as unknown as LinhaCartao[]).map((c) => ({
    id: c.id,
    topico_id: c.topico_id,
    frente: c.frente,
    verso: c.verso,
    topico: c.topicos?.nome ?? "",
  }));
  // Se o SQL da fase 13 ainda não rodou, o jogo funciona, só não guarda recorde.
  const semTabela = !!partidasRes.error;
  const partidas = semTabela ? [] : ((partidasRes.data ?? []) as Partida[]);
  const recorde = partidas.reduce((m, p) => Math.max(m, p.pontos), 0);
  const totalPontos = partidas.reduce((s, p) => s + p.pontos, 0);
  const nivel = nivelDoJogador(totalPontos);

  return (
    <>
      <h1>Arena de Cartões</h1>
      <p className="subtitulo">Responda contra o relógio com os seus próprios flashcards. Acerte em sequência para multiplicar os pontos.</p>

      <Arena
        cartoes={cartoes}
        recorde={recorde}
        nivel={nivel}
        partidasJogadas={partidas.length}
        guardaRecorde={!semTabela}
      />

      {partidas.length > 0 && (
        <section className="card">
          <h2>Últimas partidas</h2>
          <ul className="lista">
            {partidas.slice(0, 5).map((p) => (
              <li key={p.id}>
                <span>
                  <strong>{p.pontos} pontos</strong>{" "}
                  <span className="muted">
                    {p.acertos}/{p.total} acertos · combo {p.melhor_combo}
                  </span>
                </span>
                <span className="muted">{formatarData(p.created_at.slice(0, 10))}</span>
              </li>
            ))}
          </ul>
        </section>
      )}
    </>
  );
}
