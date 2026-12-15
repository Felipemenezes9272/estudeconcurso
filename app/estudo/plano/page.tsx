import Link from "next/link";
import { salvarPlanoProva } from "@/app/actions";
import { diasEntre } from "@/lib/calendario";
import { formatarData, formatarMinutos, hoje } from "@/lib/datas";
import {
  agruparSemanas,
  DIAS_PADRAO,
  estimarMinutos,
  montarPlanoProva,
  NOMES_DIA,
  type TopicoPlanejavel,
} from "@/lib/plano-prova";
import { ordenarPorPrioridade, type TopicoEntrada } from "@/lib/prioridades";
import { createClient } from "@/lib/supabase/server";

export const metadata = { title: "Plano até a prova · Estudos para Concursos" };

type LinhaTopico = {
  id: string;
  nome: string;
  status: string;
  incidencia: number;
  materias: { nome: string; peso: number; dificuldade: number; concurso_id: string; deleted_at: string | null } | null;
};

const dataCurta = (d: string) => {
  const [, m, dia] = d.split("-");
  const nome = NOMES_DIA[new Date(`${d}T12:00:00Z`).getUTCDay()];
  return `${nome.slice(0, 3)}, ${dia}/${m}`;
};

export default async function PlanoPage({
  searchParams,
}: {
  searchParams: Promise<{ concurso?: string; ok?: string }>;
}) {
  const { concurso: concursoParam, ok } = await searchParams;
  const supabase = await createClient();
  const dia = hoje();

  const [concursosRes, planosRes] = await Promise.all([
    supabase.from("concursos").select("id, nome, data_prova").is("deleted_at", null).order("created_at"),
    supabase.from("planos_prova").select("concurso_id, dias_semana, minutos_dia, margem_final"),
  ]);

  if (planosRes.error) {
    return (
      <>
        <h1>Plano até a prova</h1>
        <p className="aviso erro">
          Falta uma atualização no banco. No Supabase, abra o SQL Editor e execute o arquivo{" "}
          <code>supabase/fase18_plano_prova.sql</code> uma vez. Depois, recarregue esta página.
        </p>
      </>
    );
  }

  const concursos = (concursosRes.data ?? []) as { id: string; nome: string; data_prova: string | null }[];
  if (concursos.length === 0) {
    return (
      <>
        <h1>Plano até a prova</h1>
        <p className="vazio">
          Cadastre um concurso em <Link href="/edital">Edital</Link> para montar o plano.
        </p>
      </>
    );
  }

  const escolhido =
    concursos.find((c) => c.id === concursoParam) ??
    concursos.find((c) => c.data_prova && c.data_prova > dia) ??
    concursos[0];
  const config = (planosRes.data ?? []).find((p) => p.concurso_id === escolhido.id) as
    | { dias_semana: number[]; minutos_dia: number; margem_final: number }
    | undefined;
  const diasSemana = config?.dias_semana ?? DIAS_PADRAO;
  const minutosDia = config?.minutos_dia ?? 120;
  const margemFinal = config?.margem_final ?? 7;

  const [topicosRes, questoesRes] = await Promise.all([
    supabase
      .from("topicos")
      .select("id, nome, status, incidencia, materias(nome, peso, dificuldade, concurso_id, deleted_at)")
      .is("deleted_at", null)
      .limit(5000),
    supabase.from("registros_questoes").select("topico_id, total, acertos").is("deleted_at", null).limit(20000),
  ]);

  const desempenho = new Map<string, { total: number; acertos: number }>();
  for (const q of (questoesRes.data ?? []) as { topico_id: string; total: number; acertos: number }[]) {
    const a = desempenho.get(q.topico_id) ?? { total: 0, acertos: 0 };
    a.total += q.total;
    a.acertos += q.acertos;
    desempenho.set(q.topico_id, a);
  }

  const doConcurso = ((topicosRes.data ?? []) as unknown as LinhaTopico[]).filter(
    (t) => t.materias && !t.materias.deleted_at && t.materias.concurso_id === escolhido.id,
  );
  const dificuldadeDe = new Map(doConcurso.map((t) => [t.id, t.materias!.dificuldade]));
  const entradas: TopicoEntrada[] = doConcurso.map((t) => ({
    id: t.id,
    nome: t.nome,
    materia: t.materias!.nome,
    peso: t.materias!.peso,
    incidencia: t.incidencia,
    status: t.status,
    total: desempenho.get(t.id)?.total ?? 0,
    acertos: desempenho.get(t.id)?.acertos ?? 0,
  }));
  const topicos: TopicoPlanejavel[] = ordenarPorPrioridade(entradas)
    .filter((i) => i.prioritario)
    .map((i) => {
      const situacao = i.status === "concluido" ? "reforco" : i.status === "estudando" ? "andamento" : "novo";
      return {
        id: i.id,
        nome: i.nome,
        materia: i.materia,
        situacao,
        minutos: estimarMinutos(dificuldadeDe.get(i.id) ?? 3, situacao),
      };
    });

  const plano = montarPlanoProva({
    hoje: dia,
    dataProva: escolhido.data_prova,
    diasSemana,
    minutosDia,
    margemFinal,
    topicos,
  });

  const semanas = plano.estado === "sem-prazo" ? [] : agruparSemanas(plano.dias);
  const hojePlano = plano.estado !== "sem-prazo" ? plano.dias.find((d) => d.data === dia) : undefined;

  return (
    <>
      <h1>Plano até a prova</h1>
      <p className="subtitulo">
        Os tópicos que faltam, distribuídos até a data da prova. O plano se recalcula sozinho: se você atrasar ou adiantar, ele
        se ajusta.
      </p>

      {ok && <p className="aviso info">Plano atualizado.</p>}

      {concursos.length > 1 && (
        <nav className="subabas" aria-label="Concurso">
          {concursos.map((c) => (
            <Link key={c.id} href={`/estudo/plano?concurso=${c.id}`} className={c.id === escolhido.id ? "ativa" : undefined}>
              {c.nome}
            </Link>
          ))}
        </nav>
      )}

      <section className="card">
        <h2>{escolhido.nome}</h2>
        {escolhido.data_prova && diasEntre(dia, escolhido.data_prova) > 0 ? (
          <div className="grid">
            <div className="stat destaque">
              <div className="valor">{diasEntre(dia, escolhido.data_prova)}</div>
              <div className="rotulo">dias até a prova ({formatarData(escolhido.data_prova)})</div>
            </div>
            {plano.estado !== "sem-prazo" && (
              <>
                <div className="stat">
                  <div className="valor">{topicos.length}</div>
                  <div className="rotulo">tópicos a estudar ({formatarMinutos(plano.minutosNecessarios)})</div>
                </div>
                <div className={`stat plano-${plano.estado}`}>
                  <div className="valor">{plano.coberturaPct}%</div>
                  <div className="rotulo">do conteúdo cabe no plano</div>
                </div>
              </>
            )}
          </div>
        ) : (
          <p className="aviso atencao">{plano.estado === "sem-prazo" ? plano.motivo : ""}</p>
        )}

        {plano.estado === "no-prazo" && (
          <p className="aviso info">Você está no prazo: tudo cabe no tempo que você tem, com folga para revisões.</p>
        )}
        {plano.estado === "apertado" && (
          <p className="aviso atencao">
            O plano está apertado: quase todo o tempo disponível já está ocupado. Qualquer dia perdido pode empurrar tópicos
            para fora.
          </p>
        )}
        {plano.estado === "inviavel" && (
          <div className="aviso erro">
            <p style={{ margin: 0 }}>
              Do jeito que está, <strong>{plano.foraDoPlano.length}</strong>{" "}
              {plano.foraDoPlano.length === 1 ? "tópico não cabe" : "tópicos não cabem"} antes da prova.
            </p>
            <ul style={{ margin: "8px 0 0" }}>
              {plano.minutosDiaNecessarios !== null && plano.minutosDiaNecessarios > minutosDia && (
                <li>
                  Estudar cerca de <strong>{formatarMinutos(plano.minutosDiaNecessarios)}</strong> por dia (hoje são{" "}
                  {formatarMinutos(minutosDia)}).
                </li>
              )}
              <li>Incluir mais dias da semana, como o domingo.</li>
              <li>Reduzir os dias de revisão final ({margemFinal}) ou focar nas matérias de maior peso.</li>
            </ul>
          </div>
        )}
      </section>

      <section className="card">
        <h2>Seu ritmo</h2>
        <form action={salvarPlanoProva} className="stack">
          <input type="hidden" name="concurso_id" value={escolhido.id} />
          <label>
            Data da prova
            <input type="date" name="data_prova" defaultValue={escolhido.data_prova ?? ""} min={dia} required />
          </label>
          <fieldset className="dias-semana">
            <legend>Dias em que você estuda</legend>
            {[1, 2, 3, 4, 5, 6, 0].map((d) => (
              <label key={d} className="dia-opcao">
                <input type="checkbox" name="dias" value={d} defaultChecked={diasSemana.includes(d)} />
                <span>{NOMES_DIA[d].slice(0, 3)}</span>
              </label>
            ))}
          </fieldset>
          <div className="row">
            <label style={{ flex: 1, minWidth: 160 }}>
              Minutos por dia
              <input type="number" name="minutos_dia" min={15} max={960} step={5} defaultValue={minutosDia} required />
            </label>
            <label style={{ flex: 1, minWidth: 160 }}>
              Dias de revisão final
              <input type="number" name="margem_final" min={0} max={60} defaultValue={margemFinal} required />
            </label>
          </div>
          <p className="muted">
            Cerca de 25% do tempo de cada dia fica livre para as revisões e questões. Os dias de revisão final, antes da prova,
            ficam sem tópicos novos, só para revisar e fazer simulados.
          </p>
          <button className="primario">Salvar e recalcular</button>
        </form>
      </section>

      {plano.estado !== "sem-prazo" && (
        <>
          {hojePlano && (
            <section className="card">
              <h2>Hoje no plano</h2>
              <ul className="lista">
                {hojePlano.itens.map((i, n) => (
                  <li key={n}>
                    <span>
                      <Link href={`/estudo/topico?topico=${i.topicoId}`}>{i.nome}</Link>{" "}
                      <span className="muted">
                        {i.materia}
                        {i.parcial ? " · parte" : ""}
                        {i.situacao === "reforco" ? " · reforço" : ""}
                      </span>
                    </span>
                    <span className="muted">{formatarMinutos(i.minutos)}</span>
                  </li>
                ))}
              </ul>
            </section>
          )}

          {semanas.length > 0 && (
            <section className="card">
              <h2>Semana a semana</h2>
              {semanas.map((s, idx) => (
                <details key={s.inicio} open={idx === 0} style={{ marginTop: 8 }}>
                  <summary>
                    Semana de {formatarData(s.inicio)}{" "}
                    <span className="muted">
                      · {s.dias.reduce((t, d) => t + d.itens.length, 0)} blocos de estudo
                    </span>
                  </summary>
                  {s.dias.map((d) => (
                    <div key={d.data} className="plano-dia">
                      <strong>{dataCurta(d.data)}</strong> <span className="muted">· {formatarMinutos(d.minutos)}</span>
                      <ul>
                        {d.itens.map((i, n) => (
                          <li key={n}>
                            <Link href={`/estudo/topico?topico=${i.topicoId}`}>{i.nome}</Link>{" "}
                            <span className="muted">
                              {i.materia} · {formatarMinutos(i.minutos)}
                              {i.parcial ? " (parte)" : ""}
                            </span>
                          </li>
                        ))}
                      </ul>
                    </div>
                  ))}
                </details>
              ))}
            </section>
          )}

          {plano.revisaoFinal && (
            <section className="card">
              <h2>Revisão final</h2>
              <p style={{ margin: 0 }}>
                De {formatarData(plano.revisaoFinal.inicio)} a {formatarData(plano.revisaoFinal.fim)} ({plano.revisaoFinal.dias}{" "}
                {plano.revisaoFinal.dias === 1 ? "dia" : "dias"}): sem tópicos novos. Revise os pontos fracos, refaça os erros e
                faça simulados do <Link href="/simulados/banco">banco de questões</Link>.
              </p>
            </section>
          )}

          {plano.foraDoPlano.length > 0 && (
            <section className="card">
              <h2>Não cabem no plano</h2>
              <ul className="lista">
                {plano.foraDoPlano.map((t, n) => (
                  <li key={n}>
                    <span>
                      {t.nome} <span className="muted">{t.materia}</span>
                    </span>
                    <span className="muted">{formatarMinutos(t.minutos)}</span>
                  </li>
                ))}
              </ul>
            </section>
          )}
        </>
      )}
    </>
  );
}
